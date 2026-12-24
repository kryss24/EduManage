import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import type { MockSubjectRecord } from '../../seed'
import { serializeSubject } from './helpers'

export const subjectChangeHandlers = [
  http.post('/api/subjects/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const body = (await request.json()) as {
      classroom?: string
      teacher?: string
      name?: string
      coefficient?: number
    }

    const name = (body.name ?? '').trim()
    const coefficient = Number(body.coefficient)
    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === schoolId,
    )

    const fieldErrors: Record<string, string[]> = {}
    if (!classroom) {
      fieldErrors.classroom = ['Classe invalide pour cette école.']
    }
    if (!name) {
      fieldErrors.name = ['Le nom de la matière est obligatoire.']
    }
    if (!Number.isInteger(coefficient) || coefficient < 1) {
      fieldErrors.coefficient = ['Le coefficient doit être un entier supérieur ou égal à 1.']
    }
    if (
      classroom &&
      (!body.teacher ||
        !mockDb.classroomTeachers.some(
          (ct) => ct.classroom === classroom.id && ct.teacher === body.teacher,
        ))
    ) {
      fieldErrors.teacher = ["L'enseignant doit être affecté à cette classe."]
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const year = mockDb.years.find((y) => y.id === classroom!.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }

    if (
      mockDb.subjects.some(
        (s) => s.classroom === classroom!.id && s.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return HttpResponse.json(
        {
          detail: 'Cette matière existe déjà dans cette classe.',
          code: 'subject_already_exists',
          name: ['Une matière avec ce nom existe déjà dans cette classe.'],
        },
        { status: 409 },
      )
    }

    const now = new Date().toISOString()
    const created: MockSubjectRecord = {
      id: nextMockUuid('bbbbbbbb'),
      school: schoolId,
      classroom: classroom!.id,
      teacher: body.teacher!,
      name,
      coefficient,
      created_at: now,
      updated_at: now,
    }
    mockDb.subjects.push(created)

    return HttpResponse.json(serializeSubject(created), { status: 201 })
  }),

  http.patch('/api/subjects/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const subject = mockDb.subjects.find((s) => s.id === params.id && s.school === schoolId)
    if (!subject) {
      return HttpResponse.json({ detail: 'Matière introuvable.' }, { status: 404 })
    }

    const classroom = mockDb.classrooms.find((c) => c.id === subject.classroom)
    const year = classroom ? mockDb.years.find((y) => y.id === classroom.academic_year) : null
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }

    const body = (await request.json()) as {
      name?: string
      coefficient?: number
      teacher?: string
    }

    const nextName = (body.name ?? subject.name).trim()
    const nextCoeff =
      body.coefficient !== undefined ? Number(body.coefficient) : subject.coefficient
    const nextTeacher = body.teacher ?? subject.teacher

    const fieldErrors: Record<string, string[]> = {}
    if (!nextName) fieldErrors.name = ['Le nom de la matière est obligatoire.']
    if (!Number.isInteger(nextCoeff) || nextCoeff < 1) {
      fieldErrors.coefficient = ['Le coefficient doit être un entier supérieur ou égal à 1.']
    }
    if (
      !mockDb.classroomTeachers.some(
        (ct) => ct.classroom === subject.classroom && ct.teacher === nextTeacher,
      )
    ) {
      fieldErrors.teacher = ["L'enseignant doit être affecté à cette classe."]
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    if (
      mockDb.subjects.some(
        (s) =>
          s.id !== subject.id &&
          s.classroom === subject.classroom &&
          s.name.toLowerCase() === nextName.toLowerCase(),
      )
    ) {
      return HttpResponse.json(
        {
          detail: 'Cette matière existe déjà dans cette classe.',
          code: 'subject_already_exists',
          name: ['Une matière avec ce nom existe déjà dans cette classe.'],
        },
        { status: 409 },
      )
    }

    subject.name = nextName
    subject.coefficient = nextCoeff
    subject.teacher = nextTeacher
    subject.updated_at = new Date().toISOString()

    return HttpResponse.json(serializeSubject(subject))
  }),

  http.delete('/api/subjects/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const subject = mockDb.subjects.find((s) => s.id === params.id && s.school === schoolId)
    if (!subject) {
      return HttpResponse.json({ detail: 'Matière introuvable.' }, { status: 404 })
    }

    const classroom = mockDb.classrooms.find((c) => c.id === subject.classroom)
    const year = classroom ? mockDb.years.find((y) => y.id === classroom.academic_year) : null
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }

    if (mockDb.subjectsWithGrades.has(subject.id)) {
      return HttpResponse.json(
        {
          detail: 'Impossible de supprimer cette matière car des notes y sont déjà associées.',
          code: 'subject_has_grades',
        },
        { status: 409 },
      )
    }

    mockDb.subjects = mockDb.subjects.filter((s) => s.id !== subject.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
