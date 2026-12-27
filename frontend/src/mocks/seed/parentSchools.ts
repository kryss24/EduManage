import {
  DEMO_CHILD_SCHOOL_C,
  SCHOOL_B_ID,
  SCHOOL_C_ID,
  deterministicUuid,
  SEQUENCE_DATES,
} from './constants'
import type { MockDatabaseState, MockUserRecord } from './types'

const CREATED = '2025-08-15T09:00:00Z'
/** Écart de la moyenne aux séquences 2 à 4, par rapport à la première. */
const TRENDS = [
  [1, 0.5, 2],
  [-1, 0.5, 1],
  [0.5, 1.5, 1],
]

/**
 * Parent de démonstration avec des enfants dans plusieurs écoles : un enfant déjà
 * relié à l'École Horizon, et une demande de l'École Les Lauriers à confirmer.
 */
export function seedParentSchools(db: MockDatabaseState) {
  const parent = db.users.find((u) => u.role === 'PARENT')!
  const child = db.students.find((s) => s.school === SCHOOL_B_ID)!.id
  linkGuardian(db, parent, SCHOOL_B_ID, child, 900_002, parent.id)
  const classroom = db.enrollments.find((e) => e.student === child)!.classroom
  publishSequences(db, classroom)
  seedMessages(db, parent.id, child)
  seedLinkRequest(db, parent)
}

/** Fiche de parent propre à une école ; `account` vaut `null` tant qu'il n'a pas accepté. */
export function linkGuardian(
  db: MockDatabaseState,
  { first_name, last_name, email, phone }: MockUserRecord,
  school: string,
  student: string,
  index: number,
  account: string | null,
) {
  const guardian = deterministicUuid('66666666', index)
  const contact = { first_name, last_name, email, phone: phone ?? '' }
  db.guardians.push({ id: guardian, school, user: account, ...contact })
  db.studentGuardians.push({
    id: deterministicUuid('cccccccc', index),
    school,
    student,
    guardian,
    relationship: 'FATHER',
  })
}

/** Séquences 1 à 4 publiées, pour que la courbe de l'enfant ait un sens. */
function publishSequences(db: MockDatabaseState, classroom: string) {
  const director = db.users.find((u) => u.schoolId === SCHOOL_B_ID)!
  const name = `${director.first_name} ${director.last_name}`
  const sequences = db.sequences.filter((s) => s.school === SCHOOL_B_ID && s.number <= 4)
  const subjects = new Set(db.subjects.filter((s) => s.classroom === classroom).map((s) => s.id))
  const first = db.grades.filter((g) => g.school === SCHOOL_B_ID && subjects.has(g.subject))
  let index = 900_000
  for (const sequence of sequences) {
    db.sequencesWithGrades.add(sequence.id)
    const date = `${sequence.end_date}T10:00:00Z`
    if (sequence.number > 1) {
      first.forEach((grade, i) => {
        const drift = TRENDS[i % TRENDS.length]![sequence.number - 2]!
        db.grades.push({
          ...grade,
          id: deterministicUuid('e0000000', index++),
          sequence: sequence.id,
          value: Math.min(20, grade.value + drift),
          updated_at: date,
        })
      })
    }
    subjects.forEach((subject) => db.lockedSubjectSequences.add(`${subject}:${sequence.id}`))
    db.gradeWorkflows.push({
      classroom,
      sequence: sequence.id,
      school: SCHOOL_B_ID,
      status: 'PUBLISHED',
      last_return_comment: null,
      submitted_by_name: name,
      submitted_at: date,
      validated_by_name: name,
      validated_at: date,
      published_by_name: name,
      published_at: date,
      history: [],
    })
  }
}

function seedMessages(db: MockDatabaseState, parent: string, child: string) {
  const director = db.users.find((u) => u.schoolId === SCHOOL_B_ID)!.id
  db.parentNotifications.push(
    {
      id: deterministicUuid('b3000000', 11),
      school: SCHOOL_B_ID,
      parent_user: parent,
      student_id: null,
      title: 'Réunion des parents',
      message: 'Elle aura lieu samedi à 9 h, dans la cour de l’école.',
      category: 'GENERAL',
      is_read: false,
      created_at: '2026-05-12T08:00:00Z',
    },
    {
      id: deterministicUuid('b3000000', 12),
      school: SCHOOL_B_ID,
      parent_user: parent,
      student_id: child,
      title: 'Notes de la Séquence 4 publiées',
      message: 'Les notes de la Séquence 4 (CP1) sont disponibles dans Résultats.',
      category: 'GRADES',
      is_read: true,
      created_at: '2026-04-02T09:00:00Z',
    },
  )
  db.schoolNotices.push({
    id: deterministicUuid('b4000000', 11),
    school: SCHOOL_B_ID,
    author: director,
    message: 'La kermesse de l’école aura lieu le dernier samedi de juin.',
    classroom: null,
    student: null,
    visible_until: null,
    status: 'PUBLISHED',
    rejection_reason: null,
    created_at: '2026-06-04T08:00:00Z',
    updated_at: '2026-06-04T08:00:00Z',
    published_at: '2026-06-04T08:00:00Z',
  })
  db.supportRequests.push({
    id: deterministicUuid('b2000000', 11),
    school: SCHOOL_B_ID,
    parent_user: parent,
    student: child,
    subject: 'Tenue de sport',
    status: 'WAITING_SCHOOL',
    parent_satisfied_at: null,
    school_satisfied_at: null,
    messages: [
      {
        id: deterministicUuid('b5000000', 1101),
        author: parent,
        from_school: false,
        body: 'Bonjour, quel jour faut-il apporter la tenue de sport ?',
        created_at: '2026-05-10T17:00:00Z',
      },
    ],
    created_at: '2026-05-10T17:00:00Z',
    updated_at: '2026-05-10T17:00:00Z',
  })
}

/** Petite école qui a indiqué l'adresse du parent, sans son accord pour l'instant. */
function seedLinkRequest(db: MockDatabaseState, parent: MockUserRecord) {
  const stamps = { created_at: CREATED, updated_at: CREATED }
  const id = (prefix: string) => deterministicUuid(prefix, 900_001)
  const year = id('22222222')
  db.schools.push({
    id: SCHOOL_C_ID,
    name: '[DEMO] École Les Lauriers',
    city: 'Douala',
    plan: 'STANDARD',
    currency: 'XAF',
    timezone: 'Africa/Douala',
    is_active: true,
    ...stamps,
  })
  db.years.push({
    id: year,
    school: SCHOOL_C_ID,
    label: '2025-2026',
    start_date: '2025-09-01',
    end_date: '2026-06-30',
    is_active: true,
    is_archived: false,
    ...stamps,
  })
  SEQUENCE_DATES.forEach(([start_date, end_date], i) =>
    db.sequences.push({
      id: deterministicUuid('33333333', 900_001 + i),
      school: SCHOOL_C_ID,
      academic_year: year,
      number: i + 1,
      trimester: Math.floor((i + 2) / 2),
      start_date,
      end_date,
      ...stamps,
    }),
  )
  db.levels.push({
    id: id('44444444'),
    school: SCHOOL_C_ID,
    name: 'CM1',
    order: 5,
    ...stamps,
  })
  db.classrooms.push({
    id: id('55555555'),
    school: SCHOOL_C_ID,
    academic_year: year,
    academic_year_label: '2025-2026',
    level: id('44444444'),
    level_name: 'CM1',
    name: 'CM1',
    students_count: 1,
    capacity: 40,
    subjects_count: 0,
    ...stamps,
  })
  db.students.push({
    ...db.students[0]!,
    id: id('88888888'),
    school: SCHOOL_C_ID,
    matricule: 'LAU-2025-0001',
    ...DEMO_CHILD_SCHOOL_C,
  })
  db.studentMatriculeCounterBySchool[SCHOOL_C_ID] = 1
  db.enrollments.push({
    id: id('77777777'),
    school: SCHOOL_C_ID,
    student: id('88888888'),
    classroom: id('55555555'),
    academic_year: year,
  })
  linkGuardian(db, parent, SCHOOL_C_ID, id('88888888'), 900_001, null)
  db.parentLinkRequests.push({
    id: id('b6000000'),
    guardian: id('66666666'),
    parent_user: parent.id,
    created_at: '2026-06-10T08:00:00Z',
  })
}
