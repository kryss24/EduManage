import { http, HttpResponse } from 'msw'
import type {
  ClassroomTeacherItemDto,
  LanguageSection,
  SubjectDto,
  TeacherAssignmentDto,
  TeacherDetailDto,
  TeacherDto,
} from '../../api/types/teachersSubjects'
import type { UserRole } from '../../types/auth'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import {
  applySort,
  getTeacherAssignedClassroomIds,
  isValidEmail,
  isValidPhone,
  paginate,
  requireFeatureAccess,
  validateOrdering,
} from '../helpers'
import type { MockSubjectRecord, MockTeacherRecord } from '../seed'

const SALARY_AUTHORIZED_ROLES: ReadonlyArray<UserRole> = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'CASHIER',
]

function serializeTeacher(teacher: MockTeacherRecord, actorRole: UserRole): TeacherDto {
  const assignments: TeacherAssignmentDto[] = mockDb.classroomTeachers
    .filter((ct) => ct.school === teacher.school && ct.teacher === teacher.id)
    .map((ct) => {
      const classroom = mockDb.classrooms.find((c) => c.id === ct.classroom)
      if (!classroom) return null
      return {
        id: ct.id,
        classroom: classroom.id,
        classroom_name: classroom.name,
        academic_year: classroom.academic_year,
        academic_year_label: classroom.academic_year_label,
        section: ct.section,
      }
    })
    .filter((x): x is TeacherAssignmentDto => x !== null)

  const subjectsCount = mockDb.subjects.filter(
    (s) => s.school === teacher.school && s.teacher === teacher.id,
  ).length

  const base: TeacherDto = {
    id: teacher.id,
    school: teacher.school,
    user: teacher.user,
    first_name: teacher.first_name,
    last_name: teacher.last_name,
    email: teacher.email,
    phone: teacher.phone || undefined,
    language_section: teacher.language_section,
    is_active: teacher.is_active,
    assignments,
    subjects_count: subjectsCount,
    created_at: teacher.created_at,
    updated_at: teacher.updated_at,
  }

  // Règle de confidentialité : monthly_salary absent pour les rôles non autorisés
  if (SALARY_AUTHORIZED_ROLES.includes(actorRole)) {
    base.monthly_salary = teacher.monthly_salary
  }

  return base
}

function serializeSubject(subject: MockSubjectRecord): SubjectDto {
  const classroom = mockDb.classrooms.find((c) => c.id === subject.classroom)
  const teacher = mockDb.teachers.find((t) => t.id === subject.teacher)
  return {
    id: subject.id,
    school: subject.school,
    classroom: subject.classroom,
    classroom_name: classroom?.name ?? '',
    teacher: subject.teacher,
    teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : '',
    teacher_section: teacher?.language_section ?? 'FR',
    name: subject.name,
    coefficient: subject.coefficient,
    created_at: subject.created_at,
    updated_at: subject.updated_at,
  }
}

function syncTeacherUserClassroomIds(teacher: MockTeacherRecord): void {
  if (!teacher.user) return
  const user = mockDb.users.find((u) => u.id === teacher.user)
  if (!user) return
  user.assignedClassroomIds = mockDb.classroomTeachers
    .filter((ct) => ct.teacher === teacher.id)
    .map((ct) => ct.classroom)
}

function validateClassroomAssignments(
  schoolId: string,
  teacherId: string | null,
  section: LanguageSection,
  classroomIds: string[],
): Response | null {
  for (const classroomId of classroomIds) {
    const classroom = mockDb.classrooms.find(
      (c) => c.id === classroomId && c.school === schoolId,
    )
    if (!classroom) {
      return HttpResponse.json(
        { classroom_ids: ['Une des classes sélectionnées est invalide.'] },
        { status: 400 },
      )
    }
    const conflict = mockDb.classroomTeachers.find(
      (ct) => ct.classroom === classroom.id && ct.section === section && ct.teacher !== teacherId,
    )
    if (conflict) {
      return HttpResponse.json(
        {
          detail: `La classe ${classroom.name} possède déjà un enseignant pour la section ${section}.`,
          code: 'section_already_assigned',
        },
        { status: 409 },
      )
    }
  }
  return null
}

function toClassroomTeacherItem(
  assignmentId: string,
  teacher: MockTeacherRecord,
  section: LanguageSection,
): ClassroomTeacherItemDto {
  return {
    assignment_id: assignmentId,
    teacher_id: teacher.id,
    first_name: teacher.first_name,
    last_name: teacher.last_name,
    email: teacher.email,
    phone: teacher.phone || undefined,
    section,
  }
}

export const teachersSubjectsHandlers = [
  // ---- Enseignants ----
  http.get('/api/teachers/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['last_name', 'first_name', 'language_section'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let records = mockDb.teachers.filter((t) => t.school === schoolId)

    const classroomId = url.searchParams.get('classroom')
    if (classroomId) {
      const assignedTeacherIds = new Set(
        mockDb.classroomTeachers
          .filter((ct) => ct.school === schoolId && ct.classroom === classroomId)
          .map((ct) => ct.teacher),
      )
      records = records.filter((t) => assignedTeacherIds.has(t.id))
    }

    const section = url.searchParams.get('language_section')
    if (section === 'FR' || section === 'EN') {
      records = records.filter((t) => t.language_section === section)
    }

    const isActiveParam = url.searchParams.get('is_active')
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      records = records.filter((t) => t.is_active === (isActiveParam === 'true'))
    }

    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      records = records.filter(
        (t) =>
          t.first_name.toLowerCase().includes(search) ||
          t.last_name.toLowerCase().includes(search) ||
          `${t.first_name} ${t.last_name}`.toLowerCase().includes(search) ||
          t.email.toLowerCase().includes(search) ||
          t.phone.toLowerCase().includes(search),
      )
    }

    let items = records.map((t) => serializeTeacher(t, auth.user.role))
    items = applySort(items, orderingOrErr ?? 'last_name', {
      last_name: (t) => `${t.last_name} ${t.first_name}`.toLowerCase(),
      first_name: (t) => `${t.first_name} ${t.last_name}`.toLowerCase(),
      language_section: (t) => t.language_section,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.get('/api/teachers/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const teacher = mockDb.teachers.find((t) => t.id === params.id && t.school === schoolId)
    if (!teacher) {
      return HttpResponse.json({ detail: 'Enseignant introuvable.' }, { status: 404 })
    }

    const detail: TeacherDetailDto = {
      ...serializeTeacher(teacher, auth.user.role),
      subjects: mockDb.subjects
        .filter((s) => s.school === schoolId && s.teacher === teacher.id)
        .map(serializeSubject),
    }

    return HttpResponse.json(detail)
  }),

  http.post('/api/teachers/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      email?: string
      phone?: string
      language_section?: LanguageSection
      monthly_salary?: number | null
      classroom_ids?: string[]
      is_active?: boolean
    }

    const firstName = (body.first_name ?? '').trim()
    const lastName = (body.last_name ?? '').trim()
    const email = (body.email ?? '').trim().toLowerCase()
    const phone = (body.phone ?? '').trim()
    const section = body.language_section
    const classroomIds = Array.isArray(body.classroom_ids)
      ? Array.from(new Set(body.classroom_ids))
      : []

    const fieldErrors: Record<string, string[]> = {}
    if (!firstName) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!lastName) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!email || !isValidEmail(email)) {
      fieldErrors.email = ['Saisissez une adresse e-mail valide.']
    } else if (
      mockDb.teachers.some((t) => t.school === schoolId && t.email.toLowerCase() === email)
    ) {
      fieldErrors.email = ['Un enseignant avec cette adresse e-mail existe déjà dans cette école.']
    }
    if (phone && !isValidPhone(phone)) {
      fieldErrors.phone = [
        'Le numéro de téléphone doit contenir entre 8 et 15 chiffres (« + » optionnel).',
      ]
    }
    if (section !== 'FR' && section !== 'EN') {
      fieldErrors.language_section = ['La section linguistique doit être FR ou EN.']
    }
    if (
      body.monthly_salary !== undefined &&
      body.monthly_salary !== null &&
      (!Number.isInteger(body.monthly_salary) || body.monthly_salary < 0)
    ) {
      fieldErrors.monthly_salary = ['Le salaire mensuel doit être un entier positif en FCFA.']
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const assignConflict = validateClassroomAssignments(schoolId, null, section!, classroomIds)
    if (assignConflict) return assignConflict

    const now = new Date().toISOString()
    const created: MockTeacherRecord = {
      id: nextMockUuid('99999999'),
      school: schoolId,
      user: null,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      language_section: section!,
      is_active: body.is_active ?? true,
      monthly_salary: body.monthly_salary ?? null,
      created_at: now,
      updated_at: now,
    }
    mockDb.teachers.push(created)

    for (const classroomId of classroomIds) {
      mockDb.classroomTeachers.push({
        id: nextMockUuid('aaaaaaaa'),
        school: schoolId,
        classroom: classroomId,
        teacher: created.id,
        section: created.language_section,
      })
    }

    return HttpResponse.json(serializeTeacher(created, auth.user.role), { status: 201 })
  }),

  http.patch('/api/teachers/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const teacher = mockDb.teachers.find((t) => t.id === params.id && t.school === schoolId)
    if (!teacher) {
      return HttpResponse.json({ detail: 'Enseignant introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      email?: string
      phone?: string
      language_section?: LanguageSection
      monthly_salary?: number | null
      classroom_ids?: string[]
      is_active?: boolean
    }

    const nextFirst = (body.first_name ?? teacher.first_name).trim()
    const nextLast = (body.last_name ?? teacher.last_name).trim()
    const nextEmail = (body.email ?? teacher.email).trim().toLowerCase()
    const nextPhone = (body.phone ?? teacher.phone).trim()
    const nextSection = body.language_section ?? teacher.language_section

    const fieldErrors: Record<string, string[]> = {}
    if (!nextFirst) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!nextLast) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!nextEmail || !isValidEmail(nextEmail)) {
      fieldErrors.email = ['Saisissez une adresse e-mail valide.']
    } else if (
      mockDb.teachers.some(
        (t) => t.id !== teacher.id && t.school === schoolId && t.email.toLowerCase() === nextEmail,
      )
    ) {
      fieldErrors.email = ['Un enseignant avec cette adresse e-mail existe déjà dans cette école.']
    }
    if (nextPhone && !isValidPhone(nextPhone)) {
      fieldErrors.phone = ['Numéro de téléphone invalide.']
    }
    if (nextSection !== 'FR' && nextSection !== 'EN') {
      fieldErrors.language_section = ['Section linguistique invalide.']
    }
    if (
      body.monthly_salary !== undefined &&
      body.monthly_salary !== null &&
      (!Number.isInteger(body.monthly_salary) || body.monthly_salary < 0)
    ) {
      fieldErrors.monthly_salary = ['Le salaire mensuel doit être un entier positif en FCFA.']
    }
    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const existingAssignments = mockDb.classroomTeachers.filter(
      (ct) => ct.school === schoolId && ct.teacher === teacher.id,
    )
    if (nextSection !== teacher.language_section && existingAssignments.length > 0) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de changer la section linguistique tant que cet enseignant est affecté à des classes.',
          code: 'teacher_has_assignments',
        },
        { status: 409 },
      )
    }

    if (body.classroom_ids !== undefined) {
      const nextIds = Array.from(new Set(body.classroom_ids))
      const assignConflict = validateClassroomAssignments(
        schoolId,
        teacher.id,
        nextSection,
        nextIds,
      )
      if (assignConflict) return assignConflict

      for (const ct of existingAssignments) {
        if (!nextIds.includes(ct.classroom)) {
          const carriesSubject = mockDb.subjects.some(
            (s) => s.classroom === ct.classroom && s.teacher === teacher.id,
          )
          if (carriesSubject) {
            return HttpResponse.json(
              {
                detail:
                  'Impossible de retirer une classe où cet enseignant est titulaire de matières.',
                code: 'teacher_has_subjects_in_classroom',
              },
              { status: 409 },
            )
          }
        }
      }

      mockDb.classroomTeachers = mockDb.classroomTeachers.filter(
        (ct) => !(ct.school === schoolId && ct.teacher === teacher.id),
      )
      for (const classroomId of nextIds) {
        mockDb.classroomTeachers.push({
          id: nextMockUuid('aaaaaaaa'),
          school: schoolId,
          classroom: classroomId,
          teacher: teacher.id,
          section: nextSection,
        })
      }
    }

    teacher.first_name = nextFirst
    teacher.last_name = nextLast
    teacher.email = nextEmail
    teacher.phone = nextPhone
    teacher.language_section = nextSection
    if (body.monthly_salary !== undefined) {
      teacher.monthly_salary = body.monthly_salary
    }
    if (typeof body.is_active === 'boolean') {
      teacher.is_active = body.is_active
    }
    teacher.updated_at = new Date().toISOString()
    syncTeacherUserClassroomIds(teacher)

    return HttpResponse.json(serializeTeacher(teacher, auth.user.role))
  }),

  http.delete('/api/teachers/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const teacher = mockDb.teachers.find((t) => t.id === params.id && t.school === schoolId)
    if (!teacher) {
      return HttpResponse.json({ detail: 'Enseignant introuvable.' }, { status: 404 })
    }

    const hasDeps =
      mockDb.classroomTeachers.some((ct) => ct.teacher === teacher.id) ||
      mockDb.subjects.some((s) => s.teacher === teacher.id)
    if (hasDeps) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de supprimer cet enseignant car il est affecté à des classes ou des matières.',
          code: 'teacher_has_dependencies',
        },
        { status: 409 },
      )
    }

    mockDb.teachers = mockDb.teachers.filter((t) => t.id !== teacher.id)
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- Affectations classe ↔ enseignant ----
  http.get('/api/classrooms/:id/teachers/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.id && c.school === schoolId,
    )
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

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.id && c.school === schoolId,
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

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.id && c.school === schoolId,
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

    const assignment = mockDb.classroomTeachers.find(
      (ct) =>
        ct.id === params.assignmentId &&
        ct.classroom === classroom.id &&
        ct.school === schoolId,
    )
    if (!assignment) {
      return HttpResponse.json({ detail: 'Affectation introuvable.' }, { status: 404 })
    }

    if (
      mockDb.subjects.some(
        (s) => s.classroom === classroom.id && s.teacher === assignment.teacher,
      )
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
      return HttpResponse.json({ classroom: ['Classe invalide pour cette école.'] }, { status: 400 })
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
    const nextCoeff = body.coefficient !== undefined ? Number(body.coefficient) : subject.coefficient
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
