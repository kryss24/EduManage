import { http, HttpResponse } from 'msw'
import type {
  GuardianInput,
  GuardianOptionDto,
  GuardianRelationship,
  StudentClassroomTeachersDto,
  StudentDetailDto,
  StudentEnrollmentSummaryDto,
  StudentGender,
  StudentGuardianDto,
  StudentListItemDto,
} from '../../api/types/students'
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
import { SCHOOL_A_ID, type MockStudentRecord } from '../seed'

const MAX_PHOTO_BYTES = 2 * 1024 * 1024

function visibleStudentIdsForUser(userId: string, role: string, schoolId: string): Set<string> | null {
  if (role === 'SUPER_ADMIN' || role === 'SCHOOL_ADMIN') {
    return null
  }
  if (role === 'TEACHER') {
    const user = mockDb.users.find((u) => u.id === userId)
    if (!user) return new Set()
    const classroomIds = getTeacherAssignedClassroomIds(user, schoolId)
    const ids = mockDb.enrollments
      .filter((e) => e.school === schoolId && classroomIds.includes(e.classroom))
      .map((e) => e.student)
    return new Set(ids)
  }
  if (role === 'PARENT') {
    const guardianIds = mockDb.guardians
      .filter((g) => g.school === schoolId && g.user === userId)
      .map((g) => g.id)
    const ids = mockDb.studentGuardians
      .filter((sg) => sg.school === schoolId && guardianIds.includes(sg.guardian))
      .map((sg) => sg.student)
    return new Set(ids)
  }
  return new Set()
}

function resolveEnrollment(
  studentId: string,
  schoolId: string,
  preferredYearId?: string | null,
): StudentEnrollmentSummaryDto | null {
  const activeYear = mockDb.years.find((y) => y.school === schoolId && y.is_active) ?? null
  const targetYearId = preferredYearId ?? activeYear?.id ?? null

  const studentEnrollments = mockDb.enrollments.filter(
    (e) => e.school === schoolId && e.student === studentId,
  )
  const enrollment =
    (targetYearId ? studentEnrollments.find((e) => e.academic_year === targetYearId) : undefined) ??
    studentEnrollments[0]
  if (!enrollment) return null

  const classroom = mockDb.classrooms.find((c) => c.id === enrollment.classroom)
  const year = mockDb.years.find((y) => y.id === enrollment.academic_year)
  if (!classroom || !year) return null

  return {
    id: enrollment.id,
    classroom: classroom.id,
    classroom_name: classroom.name,
    academic_year: year.id,
    academic_year_label: year.label,
  }
}

function serializeStudentGuardians(studentId: string, schoolId: string): StudentGuardianDto[] {
  return mockDb.studentGuardians
    .filter((sg) => sg.school === schoolId && sg.student === studentId)
    .map((sg): StudentGuardianDto | null => {
      const guardian = mockDb.guardians.find((g) => g.id === sg.guardian)
      if (!guardian) return null
      return {
        guardian_id: guardian.id,
        first_name: guardian.first_name,
        last_name: guardian.last_name,
        phone: guardian.phone,
        email: guardian.email || undefined,
        relationship: sg.relationship,
      }
    })
    .filter((x): x is StudentGuardianDto => x !== null)
}

function resolveClassroomTeachers(classroomId: string | undefined): StudentClassroomTeachersDto {
  if (!classroomId) {
    return { fr_teacher: null, en_teacher: null }
  }
  const assignments = mockDb.classroomTeachers.filter((ct) => ct.classroom === classroomId)
  const mapTeacher = (section: 'FR' | 'EN') => {
    const ct = assignments.find((a) => a.section === section)
    if (!ct) return null
    const teacher = mockDb.teachers.find((t) => t.id === ct.teacher)
    if (!teacher) return null
    return {
      id: teacher.id,
      full_name: `${teacher.first_name} ${teacher.last_name}`.trim(),
      phone: teacher.phone || undefined,
      email: teacher.email || undefined,
    }
  }
  return {
    fr_teacher: mapTeacher('FR'),
    en_teacher: mapTeacher('EN'),
  }
}

function serializeStudent(
  student: MockStudentRecord,
  preferredYearId?: string | null,
): StudentListItemDto {
  return {
    id: student.id,
    school: student.school,
    matricule: student.matricule,
    first_name: student.first_name,
    last_name: student.last_name,
    birth_date: student.birth_date,
    gender: student.gender,
    photo_url: student.photo_url,
    current_enrollment: resolveEnrollment(student.id, student.school, preferredYearId),
    guardians: serializeStudentGuardians(student.id, student.school),
    created_at: student.created_at,
    updated_at: student.updated_at,
  }
}

function serializeStudentDetail(
  student: MockStudentRecord,
  preferredYearId?: string | null,
): StudentDetailDto {
  const base = serializeStudent(student, preferredYearId)
  return {
    ...base,
    classroom_teachers: resolveClassroomTeachers(base.current_enrollment?.classroom),
  }
}

function upsertGuardianForSchool(schoolId: string, input: GuardianInput): string {
  const normalizedPhone = input.phone.trim()
  const existing = mockDb.guardians.find(
    (g) => g.school === schoolId && g.phone.trim() === normalizedPhone,
  )
  if (existing) {
    if (!existing.first_name && input.first_name) {
      existing.first_name = input.first_name.trim()
    }
    if (!existing.last_name && input.last_name) {
      existing.last_name = input.last_name.trim()
    }
    return existing.id
  }

  const createdId = nextMockUuid('66666666')
  mockDb.guardians.push({
    id: createdId,
    school: schoolId,
    user: null,
    first_name: (input.first_name ?? '').trim(),
    last_name: input.last_name.trim(),
    phone: normalizedPhone,
    email: (input.email ?? '').trim(),
  })
  return createdId
}

function validateGuardianInputs(guardians: unknown): {
  items: GuardianInput[]
  error?: string
} {
  if (!Array.isArray(guardians) || guardians.length === 0) {
    return { items: [], error: 'Veuillez renseigner au moins un tuteur.' }
  }
  const parsed: GuardianInput[] = []
  for (const item of guardians) {
    if (!item || typeof item !== 'object') {
      return { items: [], error: 'Données de tuteur invalides.' }
    }
    const g = item as Partial<GuardianInput>
    const lastName = (g.last_name ?? '').trim()
    const phone = (g.phone ?? '').trim()
    const email = (g.email ?? '').trim()
    if (!lastName) {
      return { items: [], error: 'Le nom du tuteur est obligatoire.' }
    }
    if (!phone || !isValidPhone(phone)) {
      return {
        items: [],
        error: 'Le téléphone du tuteur doit contenir entre 8 et 15 chiffres (« + » optionnel).',
      }
    }
    if (email && !isValidEmail(email)) {
      return { items: [], error: "L'adresse e-mail du tuteur est invalide." }
    }
    parsed.push({
      first_name: (g.first_name ?? '').trim(),
      last_name: lastName,
      phone,
      email,
      relationship: (g.relationship ?? 'TUTOR') as GuardianRelationship,
    })
  }
  return { items: parsed }
}

function hasValidImageMagicBytes(bytes: Uint8Array): boolean {
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  return isPng || isJpeg
}

function extractMultipartFileBytes(raw: Uint8Array): Uint8Array | null {
  // Recherche la séquence \r\n\r\n marquant la fin des en-têtes multipart de la première partie
  let headerEnd = -1
  for (let i = 0; i < raw.length - 3; i += 1) {
    if (raw[i] === 13 && raw[i + 1] === 10 && raw[i + 2] === 13 && raw[i + 3] === 10) {
      headerEnd = i + 4
      break
    }
  }
  if (headerEnd === -1) return null

  // Retire le délimiteur de fin (\r\n--boundary--) s'il est présent
  let bodyEnd = raw.length
  for (let i = raw.length - 4; i >= headerEnd; i -= 1) {
    if (raw[i] === 13 && raw[i + 1] === 10 && raw[i + 2] === 45 && raw[i + 3] === 45) {
      bodyEnd = i
      break
    }
  }
  return raw.slice(headerEnd, bodyEnd)
}

function buildReencodedAvatarSvg(student: MockStudentRecord): string {
  const initials = `${student.first_name[0] ?? ''}${student.last_name[0] ?? ''}`.toUpperCase() || 'EL'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#15803d"/><text x="48" y="55" font-family="sans-serif" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">${initials}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export const studentsHandlers = [
  http.get('/api/students/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, [
      'last_name',
      'first_name',
      'matricule',
      'created_at',
    ])
    if (orderingOrErr instanceof Response) return orderingOrErr

    const yearId = url.searchParams.get('academic_year')
    const classroomId = url.searchParams.get('classroom')
    const gender = url.searchParams.get('gender')
    const search = url.searchParams.get('search')?.trim().toLowerCase()

    const visibleIds = visibleStudentIdsForUser(auth.user.id, auth.user.role, schoolId)

    let records = mockDb.students.filter((s) => s.school === schoolId)
    if (visibleIds) {
      records = records.filter((s) => visibleIds.has(s.id))
    }

    if (classroomId) {
      const enrolledInClass = new Set(
        mockDb.enrollments
          .filter((e) => e.school === schoolId && e.classroom === classroomId)
          .map((e) => e.student),
      )
      records = records.filter((s) => enrolledInClass.has(s.id))
    }

    if (yearId) {
      const enrolledInYear = new Set(
        mockDb.enrollments
          .filter((e) => e.school === schoolId && e.academic_year === yearId)
          .map((e) => e.student),
      )
      records = records.filter((s) => enrolledInYear.has(s.id))
    }

    if (gender === 'M' || gender === 'F') {
      records = records.filter((s) => s.gender === gender)
    }

    let items = records.map((s) => serializeStudent(s, yearId))

    if (search) {
      items = items.filter((s) => {
        const matchIdentity =
          s.first_name.toLowerCase().includes(search) ||
          s.last_name.toLowerCase().includes(search) ||
          `${s.first_name} ${s.last_name}`.toLowerCase().includes(search) ||
          s.matricule.toLowerCase().includes(search)
        const matchGuardian = s.guardians.some(
          (g) =>
            g.first_name.toLowerCase().includes(search) ||
            g.last_name.toLowerCase().includes(search) ||
            g.phone.toLowerCase().includes(search),
        )
        return matchIdentity || matchGuardian
      })
    }

    items = applySort(items, orderingOrErr ?? 'last_name', {
      last_name: (s) => `${s.last_name} ${s.first_name}`.toLowerCase(),
      first_name: (s) => `${s.first_name} ${s.last_name}`.toLowerCase(),
      matricule: (s) => s.matricule.toLowerCase(),
      created_at: (s) => s.created_at,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.get('/api/students/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const visibleIds = visibleStudentIdsForUser(auth.user.id, auth.user.role, schoolId)
    if (visibleIds && !visibleIds.has(student.id)) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    return HttpResponse.json(serializeStudentDetail(student))
  }),

  http.post('/api/students/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      birth_date?: string
      gender?: StudentGender
      classroom?: string
      guardians?: GuardianInput[]
    }

    const firstName = (body.first_name ?? '').trim()
    const lastName = (body.last_name ?? '').trim()
    const birthDate = (body.birth_date ?? '').trim()
    const gender = body.gender

    const fieldErrors: Record<string, string[]> = {}
    if (!firstName) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!lastName) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      fieldErrors.birth_date = ['Saisissez une date de naissance valide.']
    } else if (birthDate > new Date().toISOString().slice(0, 10)) {
      fieldErrors.birth_date = ['La date de naissance doit être dans le passé.']
    }
    if (gender !== 'M' && gender !== 'F') {
      fieldErrors.gender = ['Le sexe doit être Masculin (M) ou Féminin (F).']
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === schoolId,
    )
    if (!classroom) {
      fieldErrors.classroom = ['Classe invalide pour cette école.']
    }

    const guardianValidation = validateGuardianInputs(body.guardians)
    if (guardianValidation.error) {
      fieldErrors.guardians = [guardianValidation.error]
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const year = mockDb.years.find((y) => y.id === classroom!.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          detail: "Impossible d'inscrire un élève dans une année scolaire archivée.",
          code: 'year_archived',
        },
        { status: 409 },
      )
    }

    const schoolCode = schoolId === SCHOOL_A_ID ? 'A' : 'B'
    const nextNum = (mockDb.studentMatriculeCounterBySchool[schoolId] ?? 0) + 1
    mockDb.studentMatriculeCounterBySchool[schoolId] = nextNum
    const matricule = `EDU-${schoolCode}-${String(nextNum).padStart(4, '0')}`

    const now = new Date().toISOString()
    const created: MockStudentRecord = {
      id: nextMockUuid('88888888'),
      school: schoolId,
      matricule,
      first_name: firstName,
      last_name: lastName,
      birth_date: birthDate,
      gender: gender!,
      photo_url: null,
      created_at: now,
      updated_at: now,
    }
    mockDb.students.push(created)

    mockDb.enrollments.push({
      id: nextMockUuid('77777777'),
      school: schoolId,
      student: created.id,
      classroom: classroom!.id,
      academic_year: classroom!.academic_year,
    })

    for (const gInput of guardianValidation.items) {
      const guardianId = upsertGuardianForSchool(schoolId, gInput)
      const alreadyLinked = mockDb.studentGuardians.some(
        (sg) => sg.student === created.id && sg.guardian === guardianId,
      )
      if (!alreadyLinked) {
        mockDb.studentGuardians.push({
          id: nextMockUuid('cccccccc'),
          school: schoolId,
          student: created.id,
          guardian: guardianId,
          relationship: gInput.relationship ?? 'TUTOR',
        })
      }
    }

    return HttpResponse.json(serializeStudentDetail(created), { status: 201 })
  }),

  http.patch('/api/students/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      birth_date?: string
      gender?: StudentGender
      classroom?: string
      guardians?: GuardianInput[]
    }

    const nextFirst = (body.first_name ?? student.first_name).trim()
    const nextLast = (body.last_name ?? student.last_name).trim()
    const nextBirth = (body.birth_date ?? student.birth_date).trim()
    const nextGender = body.gender ?? student.gender

    const fieldErrors: Record<string, string[]> = {}
    if (!nextFirst) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!nextLast) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!nextBirth || !/^\d{4}-\d{2}-\d{2}$/.test(nextBirth)) {
      fieldErrors.birth_date = ['Date de naissance invalide.']
    }
    if (nextGender !== 'M' && nextGender !== 'F') {
      fieldErrors.gender = ['Sexe invalide.']
    }

    if (body.guardians !== undefined) {
      const guardianValidation = validateGuardianInputs(body.guardians)
      if (guardianValidation.error) {
        fieldErrors.guardians = [guardianValidation.error]
      }
    }

    let nextClassroom = null
    if (body.classroom) {
      nextClassroom =
        mockDb.classrooms.find((c) => c.id === body.classroom && c.school === schoolId) ?? null
      if (!nextClassroom) {
        fieldErrors.classroom = ['Classe invalide pour cette école.']
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    if (nextClassroom) {
      const year = mockDb.years.find((y) => y.id === nextClassroom.academic_year)
      if (year?.is_archived) {
        return HttpResponse.json(
          {
            detail: "Impossible d'inscrire dans une année scolaire archivée.",
            code: 'year_archived',
          },
          { status: 409 },
        )
      }

      const existingEnrollment = mockDb.enrollments.find(
        (e) =>
          e.school === schoolId &&
          e.student === student.id &&
          e.academic_year === nextClassroom.academic_year,
      )
      if (existingEnrollment) {
        existingEnrollment.classroom = nextClassroom.id
      } else {
        mockDb.enrollments.push({
          id: nextMockUuid('77777777'),
          school: schoolId,
          student: student.id,
          classroom: nextClassroom.id,
          academic_year: nextClassroom.academic_year,
        })
      }
    }

    if (body.guardians !== undefined) {
      const guardianValidation = validateGuardianInputs(body.guardians)
      mockDb.studentGuardians = mockDb.studentGuardians.filter(
        (sg) => !(sg.school === schoolId && sg.student === student.id),
      )
      for (const gInput of guardianValidation.items) {
        const guardianId = upsertGuardianForSchool(schoolId, gInput)
        if (
          !mockDb.studentGuardians.some(
            (sg) => sg.student === student.id && sg.guardian === guardianId,
          )
        ) {
          mockDb.studentGuardians.push({
            id: nextMockUuid('cccccccc'),
            school: schoolId,
            student: student.id,
            guardian: guardianId,
            relationship: gInput.relationship ?? 'TUTOR',
          })
        }
      }
    }

    student.first_name = nextFirst
    student.last_name = nextLast
    student.birth_date = nextBirth
    student.gender = nextGender
    student.updated_at = new Date().toISOString()

    return HttpResponse.json(serializeStudentDetail(student))
  }),

  http.delete('/api/students/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    if (mockDb.studentsWithDependencies.has(student.id)) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de supprimer cet élève car des notes ou paiements y sont associés.',
          code: 'student_has_dependencies',
        },
        { status: 409 },
      )
    }

    mockDb.students = mockDb.students.filter((s) => s.id !== student.id)
    mockDb.enrollments = mockDb.enrollments.filter((e) => e.student !== student.id)
    mockDb.studentGuardians = mockDb.studentGuardians.filter((sg) => sg.student !== student.id)

    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/students/:id/photo/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const rawBuffer = await request.arrayBuffer()
    const rawBytes = new Uint8Array(rawBuffer)
    const fileBytes = extractMultipartFileBytes(rawBytes)
    if (!fileBytes || fileBytes.length === 0) {
      return HttpResponse.json(
        { photo: ['Aucun fichier image fourni.'], code: 'invalid_image_format' },
        { status: 400 },
      )
    }

    if (fileBytes.length > MAX_PHOTO_BYTES) {
      return HttpResponse.json(
        {
          photo: ['La photo dépasse la taille maximale autorisée de 2 Mo.'],
          code: 'file_too_large',
        },
        { status: 400 },
      )
    }

    if (!hasValidImageMagicBytes(fileBytes)) {
      return HttpResponse.json(
        {
          photo: ['Format non supporté. Utilisez un fichier PNG ou JPG valide.'],
          code: 'invalid_image_format',
        },
        { status: 400 },
      )
    }

    // Simulation du ré-encodage côté serveur
    student.photo_url = buildReencodedAvatarSvg(student)
    student.updated_at = new Date().toISOString()

    return HttpResponse.json({ photo_url: student.photo_url })
  }),

  http.delete('/api/students/:id/photo/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }
    student.photo_url = null
    student.updated_at = new Date().toISOString()
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- Tuteurs ----
  http.get('/api/guardians/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const url = new URL(request.url)
    const search = url.searchParams.get('search')?.trim().toLowerCase()

    let items: GuardianOptionDto[] = mockDb.guardians
      .filter((g) => g.school === schoolId)
      .map((g) => ({
        id: g.id,
        school: g.school,
        first_name: g.first_name,
        last_name: g.last_name,
        phone: g.phone,
        email: g.email || undefined,
      }))

    if (search) {
      items = items.filter(
        (g) =>
          g.first_name.toLowerCase().includes(search) ||
          g.last_name.toLowerCase().includes(search) ||
          g.phone.toLowerCase().includes(search),
      )
    }

    return HttpResponse.json(paginate(items, url))
  }),

  http.post('/api/students/:id/guardians/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as
      | { guardian_id: string; relationship?: GuardianRelationship }
      | GuardianInput

    let guardianId: string
    const relationship: GuardianRelationship = body.relationship ?? 'TUTOR'

    if ('guardian_id' in body && body.guardian_id) {
      const existing = mockDb.guardians.find(
        (g) => g.id === body.guardian_id && g.school === schoolId,
      )
      if (!existing) {
        return HttpResponse.json({ detail: 'Tuteur introuvable.' }, { status: 404 })
      }
      guardianId = existing.id
    } else {
      const validation = validateGuardianInputs([body])
      if (validation.error || validation.items.length === 0) {
        return HttpResponse.json(
          { detail: validation.error ?? 'Données tuteur invalides.' },
          { status: 400 },
        )
      }
      guardianId = upsertGuardianForSchool(schoolId, validation.items[0]!)
    }

    if (
      mockDb.studentGuardians.some(
        (sg) => sg.school === schoolId && sg.student === student.id && sg.guardian === guardianId,
      )
    ) {
      return HttpResponse.json(
        { detail: 'Ce tuteur est déjà rattaché à cet élève.', code: 'guardian_already_linked' },
        { status: 409 },
      )
    }

    mockDb.studentGuardians.push({
      id: nextMockUuid('cccccccc'),
      school: schoolId,
      student: student.id,
      guardian: guardianId,
      relationship,
    })

    const guardian = mockDb.guardians.find((g) => g.id === guardianId)!
    return HttpResponse.json(
      {
        guardian_id: guardian.id,
        first_name: guardian.first_name,
        last_name: guardian.last_name,
        phone: guardian.phone,
        email: guardian.email || undefined,
        relationship,
      },
      { status: 201 },
    )
  }),

  http.delete('/api/students/:id/guardians/:guardianId/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const links = mockDb.studentGuardians.filter(
      (sg) => sg.school === schoolId && sg.student === student.id,
    )
    const target = links.find((sg) => sg.guardian === params.guardianId)
    if (!target) {
      return HttpResponse.json({ detail: 'Tuteur non rattaché à cet élève.' }, { status: 404 })
    }
    if (links.length <= 1) {
      return HttpResponse.json(
        {
          detail: 'Un élève doit conserver au moins un tuteur rattaché.',
          code: 'last_guardian_required',
        },
        { status: 409 },
      )
    }

    mockDb.studentGuardians = mockDb.studentGuardians.filter((sg) => sg.id !== target.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
