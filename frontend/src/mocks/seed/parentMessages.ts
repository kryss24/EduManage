import type { ClassroomDto } from '../../api/generated/schema'
import type { MockParentNotificationRecord } from './alerts'
import { deterministicUuid, SCHOOL_A_ID } from './constants'
import type {
  MockSupportRecord,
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

  const director = users[1]!.id
  const parent = users[4]!.id

  /** `lines` : [écrit par l'école, texte, date], du plus ancien au plus récent. */
  const thread = (
    index: number,
    fields: Pick<MockSupportRecord, 'subject' | 'status' | 'student'> & Partial<MockSupportRecord>,
    lines: [boolean, string, string][],
  ): MockSupportRecord => ({
    id: deterministicUuid('b2000000', index),
    school: SCHOOL_A_ID,
    parent_user: parent,
    parent_satisfied_at: null,
    school_satisfied_at: null,
    messages: lines.map(([fromSchool, body, date], line) => ({
      id: deterministicUuid('b5000000', index * 100 + line),
      author: fromSchool ? director : parent,
      from_school: fromSchool,
      body,
      created_at: date,
    })),
    created_at: lines[0]![2],
    updated_at: lines.at(-1)![2],
    ...fields,
  })

  const supportRequests: MockSupportRecord[] = [
    thread(
      1,
      {
        subject: 'Date de la deuxième tranche',
        status: 'RESOLVED',
        student: cp1ChildrenIds[0] ?? null,
        parent_satisfied_at: '2026-01-11T18:05:00Z',
        school_satisfied_at: '2026-01-12T07:40:00Z',
        updated_at: '2026-01-12T07:40:00Z',
      },
      [
        [
          false,
          'Bonjour, pourriez-vous confirmer la date limite de la deuxième tranche ?',
          '2026-01-10T09:00:00Z',
        ],
        [
          true,
          'Bonjour, la deuxième tranche est attendue pour le 15 février.',
          '2026-01-11T11:30:00Z',
        ],
      ],
    ),
    thread(
      2,
      {
        subject: 'Cantine du mercredi',
        status: 'WAITING_PARENT',
        student: cp1ChildrenIds[0] ?? null,
        school_satisfied_at: '2026-05-12T10:20:00Z',
      },
      [
        [false, 'Bonjour, la cantine est-elle ouverte le mercredi ?', '2026-05-11T07:45:00Z'],
        [true, 'Bonjour, oui. Le repas du mercredi est servi à midi.', '2026-05-11T09:10:00Z'],
        [
          false,
          'Merci. Faut-il l’inscrire à l’avance ou payer sur place ?',
          '2026-05-11T18:32:00Z',
        ],
        [
          true,
          'Il suffit de l’inscrire au secrétariat avant le mardi soir. Le repas se règle sur place.',
          '2026-05-12T10:20:00Z',
        ],
      ],
    ),
    thread(3, { subject: 'Livre de lecture', status: 'WAITING_SCHOOL', student: null }, [
      [
        false,
        'Bonjour, la librairie n’a plus le livre de lecture demandé. En reste-t-il à l’école ?',
        '2026-05-13T16:05:00Z',
      ],
    ]),
    thread(
      4,
      {
        subject: 'Changement de numéro',
        status: 'WAITING_SCHOOL',
        student: null,
        parent_satisfied_at: '2026-05-13T08:15:00Z',
        updated_at: '2026-05-13T08:15:00Z',
      },
      [
        [
          false,
          'Bonjour, mon numéro a changé. Pouvez-vous le corriger dans vos fiches ?',
          '2026-05-12T19:00:00Z',
        ],
        [true, 'Bonjour, c’est corrigé dans nos fiches.', '2026-05-13T07:30:00Z'],
      ],
    ),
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

  return { supportRequests, parentNotifications }
}
