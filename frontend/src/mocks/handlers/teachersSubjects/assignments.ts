import { fillVacancy } from '../../rolloverCreate'
import { http, HttpResponse } from 'msw'
import type { LanguageSection, ClassroomTeacherItemDto } from '../../../api/types/teachersSubjects'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess, getTeacherAssignedClassroomIds } from '../../helpers'
import { toClassroomTeacherItem, syncTeacherUserClassroomIds } from './helpers'

export const classroomTeacherHandlers = [
  // ---- Affectations classe ↔ enseignant ----
  http.get('/api/classrooms/:id/teachers/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const classroom = mockDb.classrooms.find((c) => c.id === params.id && c.school === schoolId)
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }
    if (
      auth.user.role === 'TEACHER' &&
      !getTeacherAssignedClassroomIds(auth.user, schoolId).includes(classroom.id)
    ) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }

    const assignments = mockDb.classroomTeachers.filter(
      (ct) => ct.school === schoolId && ct.classroom === classroom.id,
    )

    const findBySection = (section: LanguageSection): ClassroomTeacherItemDto | null => {
      const ct = assignments.find((a) => a.section === section)
      if (!ct) return null
      const teacher = mockDb.teachers.find((t) => t.id === ct.teacher)
      if (!teacher) return null
      return toClassroomTeacherItem(ct.id, teacher, ct.section)
    }

    const frTeacher = findBySection('FR')
    const enTeacher = findBySection('EN')

    return HttpResponse.json({
      classroom: classroom.id,
      fr_teacher: frTeacher,
      en_teacher: enTeacher,
      is_complete: Boolean(frTeacher && enTeacher),
    })
  }),

  http.post('/api/classrooms/:id/teachers/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const classroom = mockDb.classrooms.find((c) => c.id === params.id && c.school === schoolId)
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }

    const year = mockDb.years.find((y) => y.id === classroom.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }

    const body = (await request.json()) as { teacher?: string; section?: LanguageSection }
    const teacher = mockDb.teachers.find((t) => t.id === body.teacher && t.school === schoolId)
    if (!teacher) {
      return HttpResponse.json(
        { teacher: ['Enseignant invalide pour cette école.'] },
        { status: 400 },
      )
    }

    if (body.section && body.section !== teacher.language_section) {
      return HttpResponse.json(
        { section: ["La section doit correspondre à la section de l'enseignant."] },
        { status: 400 },
      )
    }

    const section = teacher.language_section
    const sectionConflict = mockDb.classroomTeachers.find(
      (ct) => ct.classroom === classroom.id && ct.section === section,
    )
    if (sectionConflict) {
      return HttpResponse.json(
        {
          detail: `Cette classe possède déjà un enseignant pour la section ${section === 'FR' ? 'Français' : 'Anglais'}.`,
          code: 'section_already_assigned',
        },
        { status: 409 },
      )
    }

    fillVacancy(classroom.id, teacher)
    const assignmentId = nextMockUuid('aaaaaaaa')
    mockDb.classroomTeachers.push({
      id: assignmentId,
      school: schoolId,
      classroom: classroom.id,
      teacher: teacher.id,
      section,
    })
    syncTeacherUserClassroomIds(teacher)

    return HttpResponse.json(toClassroomTeacherItem(assignmentId, teacher, section), {
      status: 201,
    })
  }),

  http.delete('/api/classrooms/:id/teachers/:assignmentId/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const classroom = mockDb.classrooms.find((c) => c.id === params.id && c.school === schoolId)
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }

    const year = mockDb.years.find((y) => y.id === classroom.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }

    const assignment = mockDb.classroomTeachers.find(
      (ct) =>
        ct.id === params.assignmentId && ct.classroom === classroom.id && ct.school === schoolId,
    )
    if (!assignment) {
      return HttpResponse.json({ detail: 'Affectation introuvable.' }, { status: 404 })
    }

    if (
      mockDb.subjects.some((s) => s.classroom === classroom.id && s.teacher === assignment.teacher)
    ) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de retirer cet enseignant car il est titulaire de matières dans cette classe.',
          code: 'teacher_has_subjects_in_classroom',
        },
        { status: 409 },
      )
    }

    mockDb.classroomTeachers = mockDb.classroomTeachers.filter((ct) => ct.id !== assignment.id)
    const teacher = mockDb.teachers.find((t) => t.id === assignment.teacher)
    if (teacher) {
      syncTeacherUserClassroomIds(teacher)
    }

    return new HttpResponse(null, { status: 204 })
  }),
]
