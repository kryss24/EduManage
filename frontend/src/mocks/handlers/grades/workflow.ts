import { http, HttpResponse } from 'msw'
import type {
  GradeWorkflowItemDto,
  GradeWorkflowMissingSubjectDto,
} from '../../../api/types/grades'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess, getTeacherAssignedClassroomIds } from '../../helpers'
import {
  resolveCurrentSequenceForSchool,
  getTeacherRecordIdsForUser,
  getOrCreateWorkflowRecord,
  syncClassroomSequenceLock,
} from './helpers'
import { buildWorkflowDetail } from './serializers'

export const gradeWorkflowHandlers = [
  // ---- Workflow de validation des notes (F4) ----
  http.get('/api/grades/workflow/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const classroomParam = url.searchParams.get('classroom')
    const sequenceParam = url.searchParams.get('sequence')
    const statusParam = url.searchParams.get('status')

    const sequence = sequenceParam
      ? (mockDb.sequences.find((s) => s.id === sequenceParam && s.school === auth.schoolId) ?? null)
      : resolveCurrentSequenceForSchool(auth.schoolId)

    if (sequenceParam && !sequence) {
      return HttpResponse.json({ detail: 'Séquence introuvable.' }, { status: 404 })
    }
    if (!sequence) {
      return HttpResponse.json({ results: [] })
    }

    let classrooms = mockDb.classrooms.filter(
      (c) => c.school === auth.schoolId && c.academic_year === sequence.academic_year,
    )
    if (classroomParam) {
      classrooms = classrooms.filter((c) => c.id === classroomParam)
    }

    if (auth.user.role === 'TEACHER') {
      const assignedIds = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      const teacherRecordIds = getTeacherRecordIdsForUser(auth.user, auth.schoolId)
      const subjectClassIds = new Set(
        mockDb.subjects
          .filter((s) => s.school === auth.schoolId && teacherRecordIds.includes(s.teacher))
          .map((s) => s.classroom),
      )
      classrooms = classrooms.filter((c) => assignedIds.includes(c.id) || subjectClassIds.has(c.id))
    }

    let items = classrooms
      .map(
        (c) => buildWorkflowDetail(auth.schoolId, c.id, sequence.id, auth.user.id)?.summary ?? null,
      )
      .filter((item): item is GradeWorkflowItemDto => Boolean(item))

    if (statusParam) {
      items = items.filter((item) => item.workflow_status === statusParam)
    }

    items.sort((a, b) => a.classroom_name.localeCompare(b.classroom_name, 'fr'))

    return HttpResponse.json({ results: items })
  }),

  http.get('/api/grades/workflow/detail/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const classroomId = url.searchParams.get('classroom')
    const sequenceId = url.searchParams.get('sequence')
    if (!classroomId || !sequenceId) {
      return HttpResponse.json(
        { detail: 'Les paramètres classroom et sequence sont requis.' },
        { status: 400 },
      )
    }

    if (auth.user.role === 'TEACHER') {
      const assignedIds = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      if (!assignedIds.includes(classroomId)) {
        return HttpResponse.json(
          { detail: "Vous n'avez pas accès au détail de cette classe." },
          { status: 403 },
        )
      }
    }

    const detail = buildWorkflowDetail(auth.schoolId, classroomId, sequenceId, auth.user.id)
    if (!detail) {
      return HttpResponse.json({ detail: 'Classe ou séquence introuvable.' }, { status: 404 })
    }
    return HttpResponse.json(detail)
  }),

  http.post('/api/grades/workflow/submit/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as { classroom?: string; sequence?: string }
    if (!body.classroom || !body.sequence) {
      return HttpResponse.json(
        { detail: 'classroom et sequence sont obligatoires.' },
        { status: 400 },
      )
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === auth.schoolId,
    )
    const sequence = mockDb.sequences.find(
      (s) => s.id === body.sequence && s.school === auth.schoolId,
    )
    if (!classroom || !sequence || classroom.academic_year !== sequence.academic_year) {
      return HttpResponse.json({ detail: 'Classe ou séquence introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'TEACHER') {
      const assignedIds = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      const teacherRecordIds = getTeacherRecordIdsForUser(auth.user, auth.schoolId)
      const teachesSubjectInClass = mockDb.subjects.some(
        (s) =>
          s.school === auth.schoolId &&
          s.classroom === classroom.id &&
          teacherRecordIds.includes(s.teacher),
      )
      if (!assignedIds.includes(classroom.id) && !teachesSubjectInClass) {
        return HttpResponse.json(
          { detail: 'Vous ne pouvez soumettre que les classes auxquelles vous êtes affecté.' },
          { status: 403 },
        )
      }
    }

    const year = mockDb.years.find((y) => y.id === classroom.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { code: 'year_archived', detail: 'Année scolaire archivée : soumission impossible.' },
        { status: 409 },
      )
    }

    const wf = getOrCreateWorkflowRecord(auth.schoolId, classroom.id, sequence.id)
    if (wf.status !== 'OPEN') {
      return HttpResponse.json(
        {
          code: 'invalid_workflow_transition',
          detail: 'Seule une séquence ouverte peut être soumise pour validation.',
        },
        { status: 409 },
      )
    }

    const classSubjects = mockDb.subjects.filter(
      (s) => s.school === auth.schoolId && s.classroom === classroom.id,
    )
    const enrolledStudents = mockDb.enrollments
      .filter((e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year)
      .map((e) => mockDb.students.find((st) => st.id === e.student))
      .filter((st): st is NonNullable<typeof st> => Boolean(st))

    if (classSubjects.length === 0 || enrolledStudents.length === 0) {
      return HttpResponse.json(
        {
          code: 'incomplete_grades',
          detail: 'La classe doit contenir des élèves et des matières avant soumission.',
          missing_items: [],
        },
        { status: 409 },
      )
    }

    const missingItems: GradeWorkflowMissingSubjectDto[] = []
    for (const subj of classSubjects) {
      const teacher = mockDb.teachers.find((t) => t.id === subj.teacher)
      const gradedIds = new Set(
        mockDb.grades
          .filter(
            (g) =>
              g.school === auth.schoolId && g.subject === subj.id && g.sequence === sequence.id,
          )
          .map((g) => g.student),
      )
      const missingStudents = enrolledStudents
        .filter((st) => !gradedIds.has(st.id))
        .map((st) => ({
          student_id: st.id,
          matricule: st.matricule,
          full_name: `${st.last_name} ${st.first_name}`.trim(),
        }))
      if (missingStudents.length > 0) {
        missingItems.push({
          subject: subj.id,
          subject_name: subj.name,
          teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : '',
          missing_count: missingStudents.length,
          total_students: enrolledStudents.length,
          missing_students: missingStudents,
        })
      }
    }

    if (missingItems.length > 0) {
      return HttpResponse.json(
        {
          code: 'incomplete_grades',
          detail: 'Toutes les notes doivent être saisies avant la soumission pour validation.',
          missing_items: missingItems,
        },
        { status: 409 },
      )
    }

    const nowIso = new Date().toISOString()
    const actorName = `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email
    wf.status = 'SUBMITTED'
    wf.submitted_by_name = actorName
    wf.submitted_at = nowIso
    wf.history.push({
      id: nextMockUuid('a1000000'),
      action: 'SUBMITTED',
      from_status: 'OPEN',
      to_status: 'SUBMITTED',
      actor_name: actorName,
      comment: null,
      created_at: nowIso,
    })
    syncClassroomSequenceLock(auth.schoolId, classroom.id, sequence.id, 'SUBMITTED')

    return HttpResponse.json(
      buildWorkflowDetail(auth.schoolId, classroom.id, sequence.id, auth.user.id),
    )
  }),
]
