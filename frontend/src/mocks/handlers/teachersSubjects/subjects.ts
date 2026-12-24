import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import {
  requireFeatureAccess,
  validateOrdering,
  getTeacherAssignedClassroomIds,
  applySort,
  paginate,
} from '../../helpers'
import type { MockSubjectRecord } from '../../seed'
import { serializeSubject } from './helpers'

export const subjectReadCreateHandlers = [
  // ---- Matières ----
  http.get('/api/subjects/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['name', 'coefficient'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let records = mockDb.subjects.filter((s) => s.school === schoolId)

    if (auth.user.role === 'TEACHER') {
      const assignedIds = getTeacherAssignedClassroomIds(auth.user, schoolId)
      records = records.filter((s) => assignedIds.includes(s.classroom))
    }

    const classroomId = url.searchParams.get('classroom')
    if (classroomId) {
      records = records.filter((s) => s.classroom === classroomId)
    }

    const yearId = url.searchParams.get('academic_year')
    if (yearId) {
      const yearClassroomIds = new Set(
        mockDb.classrooms.filter((c) => c.academic_year === yearId).map((c) => c.id),
      )
      records = records.filter((s) => yearClassroomIds.has(s.classroom))
    }

    const teacherId = url.searchParams.get('teacher')
    if (teacherId) {
      records = records.filter((s) => s.teacher === teacherId)
    }

    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      records = records.filter((s) => s.name.toLowerCase().includes(search))
    }

    let items = records.map(serializeSubject)
    items = applySort(items, orderingOrErr ?? 'name', {
      name: (s) => s.name.toLowerCase(),
      coefficient: (s) => s.coefficient,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.post('/api/subjects/bulk/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const body = (await request.json()) as {
      classroom?: string
      items?: Array<{ name?: string; coefficient?: number; teacher?: string }>
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === schoolId,
    )
    if (!classroom) {
      return HttpResponse.json(
        { classroom: ['Classe invalide pour cette école.'] },
        { status: 400 },
      )
    }

    const year = mockDb.years.find((y) => y.id === classroom.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }

    const rawItems = body.items
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return HttpResponse.json(
        { items: ['Sélectionnez au moins une matière à ajouter.'] },
        { status: 400 },
      )
    }

    const pending: MockSubjectRecord[] = []
    const now = new Date().toISOString()

    for (const item of rawItems) {
      const name = (item.name ?? '').trim()
      const coefficient = Number(item.coefficient)
      const teacherId = item.teacher ?? ''

      if (!name) {
        return HttpResponse.json({ detail: 'Chaque matière doit avoir un nom.' }, { status: 400 })
      }
      if (!Number.isInteger(coefficient) || coefficient < 1) {
        return HttpResponse.json(
          { coefficient: ['Le coefficient doit être un entier supérieur ou égal à 1.'] },
          { status: 400 },
        )
      }
      const isAssigned = mockDb.classroomTeachers.some(
        (ct) => ct.classroom === classroom.id && ct.teacher === teacherId,
      )
      if (!isAssigned) {
        return HttpResponse.json(
          { teacher: ["L'enseignant doit être affecté à cette classe."] },
          { status: 400 },
        )
      }

      const duplicateExisting = mockDb.subjects.some(
        (s) => s.classroom === classroom.id && s.name.toLowerCase() === name.toLowerCase(),
      )
      const duplicatePending = pending.some((p) => p.name.toLowerCase() === name.toLowerCase())
      if (duplicateExisting || duplicatePending) {
        return HttpResponse.json(
          {
            detail: `La matière « ${name} » existe déjà dans cette classe.`,
            code: 'subject_already_exists',
          },
          { status: 409 },
        )
      }

      pending.push({
        id: nextMockUuid('bbbbbbbb'),
        school: schoolId,
        classroom: classroom.id,
        teacher: teacherId,
        name,
        coefficient,
        created_at: now,
        updated_at: now,
      })
    }

    mockDb.subjects.push(...pending)
    return HttpResponse.json(
      {
        created: pending.map(serializeSubject),
        count: pending.length,
      },
      { status: 201 },
    )
  }),
]
