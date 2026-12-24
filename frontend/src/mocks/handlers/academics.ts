import { http, HttpResponse } from 'msw'
import type { AcademicYearDto, ClassroomDto, LevelDto, SequenceDto } from '../../api/generated/schema'
import {
  applySort,
  getTeacherAssignedClassroomIds,
  paginate,
  requireFeatureAccess,
  validateOrdering,
} from '../helpers'
import { mockDb, nextMockUuid } from '../db'
import { applySimulation } from '../db'

function requireAcademicsAccess(request: Request, requiredLevel: 'L' | 'E' | 'A') {
  return requireFeatureAccess(request, 'classrooms', requiredLevel)
}

function hydrateClassroom(c: ClassroomDto): ClassroomDto {
  const enrolledCount = mockDb.enrollments.filter((e) => e.classroom === c.id).length
  return {
    ...c,
    students_count: enrolledCount,
    subjects_count: mockDb.subjects.filter((s) => s.classroom === c.id).length,
  }
}

export const academicsHandlers = [
  // ---- Contexte scolaire ----
  http.get('/api/academics/context/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const activeYear =
      mockDb.years.find((y) => y.school === auth.schoolId && y.is_active) ?? null
    const sequences = activeYear
      ? mockDb.sequences
          .filter((s) => s.academic_year === activeYear.id)
          .sort((a, b) => a.number - b.number)
      : []

    // Choisit la séquence contenant la date simulée ou, hors année scolaire, la dernière
    const today = new Date().toISOString().slice(0, 10)
    const currentSequence =
      sequences.find((s) => s.start_date <= today && today <= s.end_date) ??
      sequences.at(-1) ??
      null

    const levels = mockDb.levels
      .filter((l) => l.school === auth.schoolId)
      .sort((a, b) => a.order - b.order)

    return HttpResponse.json({
      active_year: activeYear,
      sequences,
      current_sequence: currentSequence,
      levels,
    })
  }),

  // ---- Années scolaires ----
  http.get('/api/academics/years/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['start_date', 'label'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.years.filter((y) => y.school === auth.schoolId)
    const isActiveParam = url.searchParams.get('is_active')
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      items = items.filter((y) => y.is_active === (isActiveParam === 'true'))
    }
    const isArchivedParam = url.searchParams.get('is_archived')
    if (isArchivedParam === 'true' || isArchivedParam === 'false') {
      items = items.filter((y) => y.is_archived === (isArchivedParam === 'true'))
    }
    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter((y) => y.label.toLowerCase().includes(search))
    }

    items = applySort(items, orderingOrErr ?? '-start_date', {
      start_date: (y) => y.start_date,
      label: (y) => y.label.toLowerCase(),
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.post('/api/academics/years/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      label?: string
      start_date?: string
      end_date?: string
    }
    const label = (body.label ?? '').trim()
    const start_date = body.start_date ?? ''
    const end_date = body.end_date ?? ''

    if (!label) {
      return HttpResponse.json({ label: ['Ce champ est obligatoire.'] }, { status: 400 })
    }
    if (!start_date || !end_date || end_date <= start_date) {
      return HttpResponse.json(
        { end_date: ['La date de fin doit être postérieure à la date de début.'] },
        { status: 400 },
      )
    }

    const schoolYears = mockDb.years.filter((y) => y.school === auth.schoolId)
    if (schoolYears.some((y) => y.label.toLowerCase() === label.toLowerCase())) {
      return HttpResponse.json(
        { label: ['Une année scolaire avec ce libellé existe déjà pour cette école.'] },
        { status: 400 },
      )
    }
    if (schoolYears.some((y) => y.start_date <= end_date && y.end_date >= start_date)) {
      return HttpResponse.json(
        { detail: "Les dates chevauchent une autre année scolaire de l'école." },
        { status: 400 },
      )
    }

    const now = new Date().toISOString()
    const created: AcademicYearDto = {
      id: nextMockUuid('22222222'),
      school: auth.schoolId,
      label,
      start_date,
      end_date,
      is_active: false,
      is_archived: false,
      created_at: now,
      updated_at: now,
    }
    mockDb.years.push(created)
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch('/api/academics/years/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée et ne peut plus être modifiée.', code: 'year_archived' },
        { status: 409 },
      )
    }

    const body = (await request.json()) as Partial<AcademicYearDto>
    const label = (body.label ?? year.label).trim()
    const start_date = body.start_date ?? year.start_date
    const end_date = body.end_date ?? year.end_date

    if (end_date <= start_date) {
      return HttpResponse.json(
        { end_date: ['La date de fin doit être postérieure à la date de début.'] },
        { status: 400 },
      )
    }
    const others = mockDb.years.filter((y) => y.school === auth.schoolId && y.id !== year.id)
    if (others.some((y) => y.label.toLowerCase() === label.toLowerCase())) {
      return HttpResponse.json(
        { label: ['Une année scolaire avec ce libellé existe déjà pour cette école.'] },
        { status: 400 },
      )
    }
    if (others.some((y) => y.start_date <= end_date && y.end_date >= start_date)) {
      return HttpResponse.json(
        { detail: "Les dates chevauchent une autre année scolaire de l'école." },
        { status: 400 },
      )
    }

    year.label = label
    year.start_date = start_date
    year.end_date = end_date
    year.updated_at = new Date().toISOString()
    return HttpResponse.json(year)
  }),

  http.delete('/api/academics/years/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }
    const hasDeps =
      mockDb.sequences.some((s) => s.academic_year === year.id) ||
      mockDb.classrooms.some((c) => c.academic_year === year.id)
    if (hasDeps) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de supprimer cette année scolaire car des séquences ou des classes y sont rattachées.',
          code: 'year_has_dependencies',
        },
        { status: 409 },
      )
    }

    mockDb.years = mockDb.years.filter((y) => y.id !== year.id)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/academics/years/:id/activate/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: "Impossible d'activer une année scolaire archivée.", code: 'year_archived' },
        { status: 409 },
      )
    }

    for (const y of mockDb.years) {
      if (y.school === auth.schoolId) {
        y.is_active = y.id === year.id
      }
    }
    year.updated_at = new Date().toISOString()
    return HttpResponse.json(year)
  }),

  http.post('/api/academics/years/:id/archive/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_active) {
      return HttpResponse.json(
        {
          detail:
            "Impossible d'archiver l'année scolaire active. Veuillez activer d'abord une autre année scolaire.",
          code: 'conflict',
        },
        { status: 409 },
      )
    }

    year.is_archived = true
    year.updated_at = new Date().toISOString()
    return HttpResponse.json(year)
  }),

  http.post('/api/academics/years/:id/generate-sequences/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }
    if (mockDb.sequences.some((s) => s.academic_year === year.id)) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire possède déjà des séquences.', code: 'conflict' },
        { status: 409 },
      )
    }

    const raw = (await request.json()) as Array<{ start_date?: string; end_date?: string }>
    if (!Array.isArray(raw) || raw.length !== 6) {
      return HttpResponse.json(
        { detail: 'Exactement 6 plages de dates doivent être fournies.' },
        { status: 400 },
      )
    }

    const validated: Array<{ number: number; start_date: string; end_date: string }> = []
    for (let idx = 0; idx < raw.length; idx += 1) {
      const i = idx + 1
      const period = raw[idx]
      if (!period?.start_date || !period?.end_date) {
        return HttpResponse.json(
          {
            detail: `Les dates de début et de fin sont obligatoires pour la séquence ${i}.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      if (period.end_date <= period.start_date) {
        return HttpResponse.json(
          {
            detail: `La date de fin doit être postérieure à la date de début pour la séquence ${i}.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      if (period.start_date < year.start_date || period.end_date > year.end_date) {
        return HttpResponse.json(
          {
            detail: `La séquence ${i} doit être comprise dans les limites de l'année scolaire.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      const prev = validated[validated.length - 1]
      if (prev && period.start_date <= prev.end_date) {
        return HttpResponse.json(
          {
            detail: `La séquence ${i} doit commencer après la fin de la séquence ${i - 1}.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      validated.push({ number: i, start_date: period.start_date, end_date: period.end_date })
    }

    const now = new Date().toISOString()
    const created: SequenceDto[] = validated.map((item) => ({
      id: nextMockUuid('33333333'),
      school: auth.schoolId,
      academic_year: year.id,
      number: item.number,
      trimester: Math.floor((item.number + 1) / 2),
      start_date: item.start_date,
      end_date: item.end_date,
      created_at: now,
      updated_at: now,
    }))
    mockDb.sequences.push(...created)
    return HttpResponse.json(created, { status: 201 })
  }),

  // ---- Séquences ----
  http.get('/api/academics/sequences/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['number', 'start_date'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.sequences.filter((s) => s.school === auth.schoolId)
    const yearId = url.searchParams.get('academic_year')
    if (yearId) {
      items = items.filter((s) => s.academic_year === yearId)
    }
    const numberParam = url.searchParams.get('number')
    if (numberParam) {
      items = items.filter((s) => s.number === Number(numberParam))
    }

    items = applySort(items, orderingOrErr ?? 'number', {
      number: (s) => s.number,
      start_date: (s) => s.start_date,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.delete('/api/academics/sequences/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const seq = mockDb.sequences.find((s) => s.id === params.id && s.school === auth.schoolId)
    if (!seq) {
      return HttpResponse.json({ detail: 'Séquence introuvable.' }, { status: 404 })
    }
    const year = mockDb.years.find((y) => y.id === seq.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }
    if (mockDb.sequencesWithGrades.has(seq.id)) {
      return HttpResponse.json(
        {
          detail: 'Impossible de supprimer cette séquence car des notes y sont associées.',
          code: 'sequence_has_grades',
        },
        { status: 409 },
      )
    }
    mockDb.sequences = mockDb.sequences.filter((s) => s.id !== seq.id)
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- Niveaux ----
  http.get('/api/academics/levels/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['order', 'name'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.levels.filter((l) => l.school === auth.schoolId)
    items = applySort(items, orderingOrErr ?? 'order', {
      order: (l) => l.order,
      name: (l) => l.name.toLowerCase(),
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.post('/api/academics/levels/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as { name?: string; order?: number }
    const name = (body.name ?? '').trim()
    if (!name) {
      return HttpResponse.json({ name: ['Ce champ est obligatoire.'] }, { status: 400 })
    }

    const schoolLevels = mockDb.levels.filter((l) => l.school === auth.schoolId)
    if (schoolLevels.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
      return HttpResponse.json(
        { name: ['Un niveau avec ce nom existe déjà pour cette école.'] },
        { status: 400 },
      )
    }

    let order = body.order
    if (order !== undefined) {
      if (order <= 0) {
        return HttpResponse.json(
          { order: ["L'ordre doit être un entier positif supérieur à 0."] },
          { status: 400 },
        )
      }
      if (schoolLevels.some((l) => l.order === order)) {
        return HttpResponse.json(
          { order: ['Un niveau avec cet ordre existe déjà pour cette école.'] },
          { status: 400 },
        )
      }
    } else {
      order = schoolLevels.reduce((max, l) => Math.max(max, l.order), 0) + 1
    }

    const now = new Date().toISOString()
    const created: LevelDto = {
      id: nextMockUuid('44444444'),
      school: auth.schoolId,
      name,
      order,
      created_at: now,
      updated_at: now,
    }
    mockDb.levels.push(created)
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch('/api/academics/levels/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const level = mockDb.levels.find((l) => l.id === params.id && l.school === auth.schoolId)
    if (!level) {
      return HttpResponse.json({ detail: 'Niveau introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as { name?: string; order?: number }
    const name = (body.name ?? level.name).trim()
    const order = body.order ?? level.order

    const others = mockDb.levels.filter((l) => l.school === auth.schoolId && l.id !== level.id)
    if (others.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
      return HttpResponse.json(
        { name: ['Un niveau avec ce nom existe déjà pour cette école.'] },
        { status: 400 },
      )
    }
    if (order <= 0) {
      return HttpResponse.json(
        { order: ["L'ordre doit être un entier positif supérieur à 0."] },
        { status: 400 },
      )
    }
    if (others.some((l) => l.order === order)) {
      return HttpResponse.json(
        { order: ['Un niveau avec cet ordre existe déjà pour cette école.'] },
        { status: 400 },
      )
    }

    level.name = name
    level.order = order
    level.updated_at = new Date().toISOString()

    // Synchroniser level_name sur les classes liées
    for (const c of mockDb.classrooms) {
      if (c.level === level.id) {
        c.level_name = name
      }
    }

    return HttpResponse.json(level)
  }),

  http.delete('/api/academics/levels/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const level = mockDb.levels.find((l) => l.id === params.id && l.school === auth.schoolId)
    if (!level) {
      return HttpResponse.json({ detail: 'Niveau introuvable.' }, { status: 404 })
    }
    if (mockDb.classrooms.some((c) => c.level === level.id)) {
      return HttpResponse.json(
        {
          detail: 'Impossible de supprimer ce niveau car des classes y sont rattachées.',
          code: 'level_has_classrooms',
        },
        { status: 409 },
      )
    }

    mockDb.levels = mockDb.levels.filter((l) => l.id !== level.id)
    return new HttpResponse(null, { status: 204 })
  }),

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
      level__order: (c) =>
        mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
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
    const year = mockDb.years.find(
      (y) => y.id === body.academic_year && y.school === auth.schoolId,
    )
    const level = mockDb.levels.find(
      (l) => l.id === body.level && l.school === auth.schoolId,
    )

    if (!year) {
      return HttpResponse.json(
        { academic_year: ["Année scolaire invalide pour cette école."] },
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
      (c) =>
        c.academic_year === year.id &&
        c.name.toLowerCase() === name.toLowerCase(),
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
