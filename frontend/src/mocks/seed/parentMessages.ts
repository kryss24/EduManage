import type { ClassroomDto } from '../../api/generated/schema'
import { deterministicUuid, SCHOOL_A_ID } from './constants'
import type {
  MockParentSupportRecord,
  MockParentNotificationRecord,
  MockEnrollmentRecord,
  MockUserRecord,
} from './types'

interface SeedParentMessagesParams {
  cp1SchoolA: ClassroomDto | undefined
  enrollments: MockEnrollmentRecord[]
  yearAId: string
  users: MockUserRecord[]
  todayIso: string
}

/** Messages et notifications des parents. */
export function seedParentMessages({
  cp1SchoolA,
  enrollments,
  yearAId,
  users,
  todayIso,
}: SeedParentMessagesParams) {
  const cp1ChildrenIds = cp1SchoolA
    ? enrollments
        .filter((e) => e.classroom === cp1SchoolA.id && e.academic_year === yearAId)
        .map((e) => e.student)
    : []

  const parentSupportMessages: MockParentSupportRecord[] = [
    {
      id: deterministicUuid('b2000000', 1),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student: cp1ChildrenIds[0] ?? null,
      subject: 'Attestation de scolarité',
      description: 'Bonjour, pourriez-vous confirmer la date limite de la deuxième tranche ?',
      status: 'RESOLVED',
      school_reply: 'La deuxième tranche est attendue pour le 15 février.',
      created_at: '2026-01-10T09:00:00Z',
      updated_at: '2026-01-11T11:30:00Z',
    },
  ]

  const parentNotifications: MockParentNotificationRecord[] = [
    {
      id: deterministicUuid('b3000000', 1),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student_id: cp1ChildrenIds[0] ?? null,
      title: 'Notes de la Séquence 5 publiées',
      message: 'Les notes et le classement de la Séquence 5 (CP1) sont disponibles dans Résultats.',
      category: 'GRADES',
      is_read: false,
      created_at: '2026-05-11T09:00:00Z',
    },
    {
      id: deterministicUuid('b3000000', 2),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student_id: cp1ChildrenIds[0] ?? null,
      title: 'Échéance Tranche 2',
      message: 'Un versement partiel reste attendu pour solder la Tranche 2.',
      category: 'PAYMENT',
      is_read: false,
      created_at: todayIso,
    },
    {
      id: deterministicUuid('b3000000', 3),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student_id: cp1ChildrenIds[1] ?? null,
      title: 'Réunion de rentrée',
      message: 'La rencontre parents-enseignants s’est tenue avec succès.',
      category: 'GENERAL',
      is_read: true,
      created_at: '2025-09-20T08:00:00Z',
    },
  ]

  return { parentSupportMessages, parentNotifications }
}
