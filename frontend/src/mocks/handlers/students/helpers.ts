import type {
  StudentEnrollmentSummaryDto,
  StudentGuardianDto,
  StudentClassroomTeachersDto,
  StudentListItemDto,
  StudentDetailDto,
  GuardianInput,
  GuardianRelationship,
} from '../../../api/types/students'
import {
  guardianHasAccount,
  openGuardianAccount,
  parentAccountRefusal,
} from '../../accountInvitations'
import { mockDb, nextMockUuid } from '../../db'
import { isPhotoRefused } from '../../legal'
import { getTeacherAssignedClassroomIds, isValidPhone, isValidEmail } from '../../helpers'
import type { MockGuardianRecord, MockStudentRecord } from '../../seed'

export function visibleStudentIdsForUser(
  userId: string,
  role: string,
  schoolId: string,
): Set<string> | null {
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
  // Comme le serveur : pas d'inscription cette année, donc pas de classe
  const enrollment = studentEnrollments.find((e) => e.academic_year === targetYearId)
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
        has_account: guardianHasAccount(guardian),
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

export function serializeStudent(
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
    photo_refused: isPhotoRefused(student.id),
    current_enrollment: resolveEnrollment(student.id, student.school, preferredYearId),
    guardians: serializeStudentGuardians(student.id, student.school),
    created_at: student.created_at,
    updated_at: student.updated_at,
  }
}

export function serializeStudentDetail(
  student: MockStudentRecord,
  preferredYearId?: string | null,
): StudentDetailDto {
  const base = serializeStudent(student, preferredYearId)
  return {
    ...base,
    classroom_teachers: resolveClassroomTeachers(base.current_enrollment?.classroom),
  }
}

export function upsertGuardianForSchool(schoolId: string, input: GuardianInput): string {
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
    if (!existing.email && input.email) existing.email = input.email.trim()
    if (input.create_account) openGuardianAccount(existing)
    return existing.id
  }

  const created: MockGuardianRecord = {
    id: nextMockUuid('66666666'),
    school: schoolId,
    user: null,
    first_name: (input.first_name ?? '').trim(),
    last_name: input.last_name.trim(),
    phone: normalizedPhone,
    email: (input.email ?? '').trim(),
  }
  mockDb.guardians.push(created)
  if (input.create_account) openGuardianAccount(created)
  return created.id
}

/** Une invitation impossible annule tout l'enregistrement, comme sur le serveur. */
function invitationRefusal(schoolId: string, phone: string, email: string): string | null {
  const known = mockDb.guardians.find((g) => g.school === schoolId && g.phone.trim() === phone)
  if (known && guardianHasAccount(known)) return null
  return parentAccountRefusal(schoolId, known?.email || email)
}

export function validateGuardianInputs(
  guardians: unknown,
  schoolId: string,
): {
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
    const refusal = g.create_account ? invitationRefusal(schoolId, phone, email) : null
    if (refusal) return { items: [], error: refusal }
    parsed.push({
      first_name: (g.first_name ?? '').trim(),
      last_name: lastName,
      phone,
      email,
      relationship: (g.relationship ?? 'TUTOR') as GuardianRelationship,
      create_account: g.create_account === true,
    })
  }
  return { items: parsed }
}
