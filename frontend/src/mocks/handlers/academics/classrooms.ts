import { http, HttpResponse } from 'msw'
import type { ClassroomDto } from '../../../api/generated/schema'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import {
  validateOrdering,
  getTeacherAssignedClassroomIds,
  applySort,
  paginate,
} from '../../helpers'
import { requireAcademicsAccess, hydrateClassroom } from './helpers'

export const classroomHandlers = [
  // ---- Classes ----
  http.get('/api/academics/classrooms/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['name', 'level__order'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.classrooms.filter((c) => c.school === auth.schoolId)
    if (auth.user.role === 'TEACHER') {
      const assignedIds = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      items = items.filter((c) => assignedIds.includes(c.id))
    }

    const yearId = url.searchParams.get('academic_year')
    if (yearId) {
      items = items.filter((c) => c.academic_year === yearId)
    }
    const levelId = url.searchParams.get('level')
    if (levelId) {
      items = items.filter((c) => c.level === levelId)
    }
    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter((c) => c.name.toLowerCase().includes(search))
    }

    items = applySort(items, orderingOrErr ?? 'level__order', {
      name: (c) => c.name.toLowerCase(),
      level__order: (c) => mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
    }).map(hydrateClassroom)

    return HttpResponse.json(paginate(items, url))
  }),

  http.get('/api/academics/classrooms/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.id && c.school === auth.schoolId,
    )
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }
    if (
      auth.user.role === 'TEACHER' &&
      !getTeacherAssignedClassroomIds(auth.user, auth.schoolId).includes(classroom.id)
    ) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }

    return HttpResponse.json(hydrateClassroom(classroom))
  }),

  http.post('/api/academics/classrooms/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      academic_year?: string
      level?: string
      name?: string
      capacity?: number | null
    }
    const name = (body.name ?? '').trim()
    const year = mockDb.years.find((y) => y.id === body.academic_year && y.school === auth.schoolId)
    const level = mockDb.levels.find((l) => l.id === body.level && l.school === auth.schoolId)

    if (!year) {
      return HttpResponse.json(
        { academic_year: ['Année scolaire invalide pour cette école.'] },
        { status: 400 },
      )
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }
    if (!level) {
      return HttpResponse.json(
        { level: ['Niveau scolaire invalide pour cette école.'] },
        { status: 400 },
      )
    }
    if (!name) {
      return HttpResponse.json({ name: ['Ce champ est obligatoire.'] }, { status: 400 })
    }

    if (body.capacity != null && (!Number.isInteger(body.capacity) || body.capacity < 1)) {
      return HttpResponse.json(
        { capacity: ['Assurez-vous que cette valeur est supérieure ou égale à 1.'] },
        { status: 400 },
      )
    }

    const duplicate = mockDb.classrooms.some(
      (c) => c.academic_year === year.id && c.name.toLowerCase() === name.toLowerCase(),
    )
    if (duplicate) {
      return HttpResponse.json(
        { name: ['Une classe avec ce nom existe déjà pour cette année scolaire.'] },
        { status: 400 },
      )
    }

    const now = new Date().toISOString()
    const created: ClassroomDto = {
      id: nextMockUuid('55555555'),
      school: auth.schoolId,
      academic_year: year.id,
      academic_year_label: year.label,
      level: level.id,
      level_name: level.name,
      name,
      students_count: 0,
      capacity: body.capacity ?? null,
      subjects_count: 0,
      created_at: now,
      updated_at: now,
    }
    mockDb.classrooms.push(created)
    return HttpResponse.json(hydrateClassroom(created), { status: 201 })
  }),

  http.patch('/api/academics/classrooms/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.id && c.school === auth.schoolId,
    )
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

    const body = (await request.json()) as {
      academic_year?: string
      level?: string
      name?: string
      capacity?: number | null
    }
    if (body.academic_year && body.academic_year !== classroom.academic_year) {
      return HttpResponse.json(
        { academic_year: ["L'année scolaire d'une classe ne peut pas être modifiée."] },
        { status: 400 },
      )
    }

    const nextLevel = body.level
      ? mockDb.levels.find((l) => l.id === body.level && l.school === auth.schoolId)
      : mockDb.levels.find((l) => l.id === classroom.level)
    if (!nextLevel) {
      return HttpResponse.json(
        { level: ['Niveau scolaire invalide pour cette école.'] },
        { status: 400 },
      )
    }

    const nextName = (body.name ?? classroom.name).trim()
    if (!nextName) {
      return HttpResponse.json({ name: ['Ce champ est obligatoire.'] }, { status: 400 })
    }

    if (body.capacity != null && (!Number.isInteger(body.capacity) || body.capacity < 1)) {
      return HttpResponse.json(
        { capacity: ['Assurez-vous que cette valeur est supérieure ou égale à 1.'] },
        { status: 400 },
      )
    }

    const duplicate = mockDb.classrooms.some(
      (c) =>
        c.id !== classroom.id &&
        c.academic_year === classroom.academic_year &&
        c.name.toLowerCase() === nextName.toLowerCase(),
    )
    if (duplicate) {
      return HttpResponse.json(
        { name: ['Une classe avec ce nom existe déjà pour cette année scolaire.'] },
        { status: 400 },
      )
    }

    classroom.level = nextLevel.id
    classroom.level_name = nextLevel.name
    classroom.name = nextName
    if (body.capacity !== undefined) classroom.capacity = body.capacity
    classroom.updated_at = new Date().toISOString()
    return HttpResponse.json(hydrateClassroom(classroom))
  }),

  http.delete('/api/academics/classrooms/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.id && c.school === auth.schoolId,
    )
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

    const hasDeps =
      mockDb.classroomsWithDependencies.has(classroom.id) ||
      mockDb.enrollments.some((e) => e.classroom === classroom.id) ||
      mockDb.classroomTeachers.some((ct) => ct.classroom === classroom.id) ||
      mockDb.subjects.some((s) => s.classroom === classroom.id)
    if (hasDeps) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de supprimer cette classe car des ressources en dépendent (inscriptions, matières, affectations ou notes).',
          code: 'classroom_has_dependencies',
        },
        { status: 409 },
      )
    }

    mockDb.classrooms = mockDb.classrooms.filter((c) => c.id !== classroom.id)
    mockDb.schoolNotices = mockDb.schoolNotices.filter((n) => n.classroom !== classroom.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
