import type { ClassroomDto } from '../../api/generated/schema'
import { SCHOOL_A_ID, deterministicUuid } from './constants'
import type {
  MockSchoolNoticeRecord,
  MockGuardianRecord,
  MockUserRecord,
  MockEnrollmentRecord,
  MockStudentGuardianRecord,
} from './types'

interface SeedNoticesParams {
  classrooms: ClassroomDto[]
  guardians: MockGuardianRecord[]
  users: MockUserRecord[]
  enrollments: MockEnrollmentRecord[]
  studentGuardians: MockStudentGuardianRecord[]
}

/** Mots de l’école. */
export function seedNotices({
  classrooms,
  guardians,
  users,
  enrollments,
  studentGuardians,
}: SeedNoticesParams) {
  // ---- Mots aux parents : deux publiés, deux à valider, un refusé ----
  const demoClassroom = classrooms.find((c) => c.school === SCHOOL_A_ID && c.name === 'CP1')!.id
  const demoGuardian = guardians.find((g) => g.user === users[4]!.id)
  const demoChild =
    enrollments.find(
      (e) =>
        e.classroom === demoClassroom &&
        studentGuardians.some((sg) => sg.guardian === demoGuardian?.id && sg.student === e.student),
    )?.student ?? null
  const makeNotice = (
    n: number,
    author: number,
    date: string,
    message: string,
    rest: Partial<MockSchoolNoticeRecord>,
  ): MockSchoolNoticeRecord => ({
    id: deterministicUuid('b4000000', n),
    school: SCHOOL_A_ID,
    author: users[author]!.id,
    message,
    classroom: demoClassroom,
    student: null,
    visible_until: null,
    status: 'PENDING',
    rejection_reason: null,
    created_at: date,
    updated_at: date,
    published_at: rest.status === 'PUBLISHED' ? date : null,
    ...rest,
  })
  const schoolNotices = [
    makeNotice(
      1,
      1,
      '2026-06-01T08:00:00Z',
      'La remise des bulletins aura lieu le dernier vendredi du mois, de 14 h à 17 h.',
      { classroom: null, status: 'PUBLISHED' },
    ),
    makeNotice(
      2,
      2,
      '2026-06-05T08:00:00Z',
      'Sortie au jardin botanique : prévoir une casquette et une gourde.',
      { status: 'PUBLISHED' },
    ),
    makeNotice(
      3,
      2,
      '2026-06-08T10:30:00Z',
      'Un nouveau livre de lecture est à acheter avant lundi : « Le petit lecteur », CP.',
      {},
    ),
    makeNotice(
      4,
      2,
      '2026-06-09T12:15:00Z',
      'Votre enfant est venu ce matin sans son livre et sans avoir fait son devoir.',
      { student: demoChild },
    ),
    makeNotice(5, 2, '2026-06-03T09:00:00Z', 'Apportez de l’argent pour la fête.', {
      status: 'REJECTED',
      rejection_reason: 'Précisez le montant et la date.',
    }),
  ]

  return { schoolNotices }
}
