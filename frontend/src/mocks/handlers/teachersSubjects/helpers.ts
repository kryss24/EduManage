import { HttpResponse } from 'msw'
import type {
  TeacherDto,
  TeacherAssignmentDto,
  SubjectDto,
  LanguageSection,
  ClassroomTeacherItemDto,
} from '../../../api/types/teachersSubjects'
import type { UserRole } from '../../../types/auth'
import { mockDb, nextMockUuid } from '../../db'
import { isRoleClosed } from '../../spaces'
import type { MockTeacherRecord, MockSubjectRecord } from '../../seed'

const SALARY_AUTHORIZED_ROLES: ReadonlyArray<UserRole> = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'CASHIER']

export function serializeTeacher(teacher: MockTeacherRecord, actorRole: UserRole): TeacherDto {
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
    account_is_active: teacher.user
      ? !isRoleClosed(teacher.user, teacher.school, 'TEACHER')
      : null,
    assignments,
    subjects_count: subjectsCount,
    created_at: teacher.created_at,
    updated_at: teacher.updated_at,
  }

  // Règle de confidentialité : monthly_salary absent pour les rôles non autorisés
  if (SALARY_AUTHORIZED_ROLES.includes(actorRole)) {
    base.monthly_salary = teacher.monthly_salary
    base.contract_type = teacher.contract_type ?? 'PERMANENT'
    base.hourly_rate = teacher.hourly_rate ?? null
  }

  return base
}

export function serializeSubject(subject: MockSubjectRecord): SubjectDto {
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

export function syncTeacherUserClassroomIds(teacher: MockTeacherRecord): void {
  if (!teacher.user) return
  const user = mockDb.users.find((u) => u.id === teacher.user)
  if (!user) return
  user.assignedClassroomIds = mockDb.classroomTeachers
    .filter((ct) => ct.teacher === teacher.id)
    .map((ct) => ct.classroom)
}

/** L'adresse a déjà un compte ailleurs : l'enseignant doit accepter. L'école n'en sait rien. */
export function requestAccountLink(teacher: MockTeacherRecord): void {
  const account = mockDb.users.find(
    (u) => u.role !== 'SUPER_ADMIN' && u.email.toLowerCase() === teacher.email,
  )
  if (!account) return
  mockDb.teacherLinkRequests.push({
    id: nextMockUuid('b7000000'),
    teacher: teacher.id,
    teacher_user: account.id,
    created_at: teacher.created_at,
  })
}

export function validateClassroomAssignments(
  schoolId: string,
  teacherId: string | null,
  section: LanguageSection,
  classroomIds: string[],
): Response | null {
  for (const classroomId of classroomIds) {
    const classroom = mockDb.classrooms.find((c) => c.id === classroomId && c.school === schoolId)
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

export function toClassroomTeacherItem(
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
