import { deterministicUuid, SCHOOL_A_ID, SEQUENCE_DATES } from './constants'
import type { MockDatabaseState } from './types'

const AT = '2024-08-15T09:00:00Z'
const SUBJECTS = [
  ['Français', 3, 9],
  ['Mathématiques', 3, 7.5],
  ['English', 3, 10],
  ['Sciences', 2, 8.5],
] as const

/**
 * Les Palmiers, 2024-2025 : le deuxième enfant du parent de démonstration a redoublé son CP1
 * et doit encore une partie de la pension. Le parent relit cette année dans « Résultats ».
 */
export function seedPastYear(db: MockDatabaseState) {
  const school = SCHOOL_A_ID
  const year = db.years.find((y) => y.school === school && y.is_archived)!
  const current = db.classrooms.find((c) => c.school === school && c.name === 'CP1')!
  const child = db.enrollments.filter((e) => e.classroom === current.id)[1]!.student
  const id = (prefix: string, index = 0) => deterministicUuid(prefix, 950_001 + index)
  const stamps = { created_at: AT, updated_at: AT }
  const classroom = id('55555555')
  db.classrooms.push({
    ...current,
    ...stamps,
    id: classroom,
    academic_year: year.id,
    academic_year_label: year.label,
  })
  db.enrollments.push({
    id: id('bbbbbbbb'),
    school,
    student: child,
    classroom,
    academic_year: year.id,
  })
  const teacher = db.classroomTeachers.find((p) => p.classroom === current.id)!.teacher
  SUBJECTS.forEach(([name, coefficient], index) =>
    db.subjects.push({
      id: id('dddddddd', index),
      school,
      classroom,
      teacher,
      name,
      coefficient,
      ...stamps,
    }),
  )
  SEQUENCE_DATES.forEach((dates, index) => {
    const [start_date, end_date] = dates.map((d) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`)
    const sequence = id('33333333', index)
    db.sequences.push({
      id: sequence,
      school,
      academic_year: year.id,
      number: index + 1,
      trimester: Math.floor(index / 2) + 1,
      start_date: start_date!,
      end_date: end_date!,
      ...stamps,
    })
    SUBJECTS.forEach(([, , mark], row) =>
      db.grades.push({
        id: id('e0000000', index * 10 + row),
        school,
        student: child,
        subject: id('dddddddd', row),
        sequence,
        value: mark + (index % 3) * 0.5,
        entered_by: teacher,
        updated_at: `${end_date}T10:00:00Z`,
      }),
    )
    db.gradeWorkflows.push({
      classroom,
      sequence,
      school,
      status: 'PUBLISHED',
      last_return_comment: null,
      submitted_by_name: null,
      submitted_at: null,
      validated_by_name: null,
      validated_at: null,
      published_by_name: null,
      published_at: `${end_date}T10:00:00Z`,
      history: [],
    })
  })
  seedFees(db, { school, classroom, year: year.id, child, id })
}

interface FeesContext {
  school: string
  classroom: string
  year: string
  child: string
  id: (prefix: string, index?: number) => string
}

/** 140 000 FCFA en deux tranches, dont 95 000 payés. */
function seedFees(db: MockDatabaseState, { school, classroom, year, child, id }: FeesContext) {
  const installments = [
    { id: id('f1000000'), order: 1, label: 'Inscription', amount: 60_000, due_date: '2024-09-15' },
    { id: id('f1000000', 1), order: 2, label: 'Solde', amount: 80_000, due_date: '2025-01-15' },
  ]
  const config = id('f0000000')
  db.feeConfigs.push({
    id: config,
    school,
    academic_year: year,
    classroom,
    total_amount: 140_000,
    installments,
    created_at: AT,
    updated_at: AT,
  })
  db.feeConfigsWithPayments.add(config)
  installments.forEach((installment, index) =>
    db.payments.push({
      id: id('d0000000', index),
      receipt_number: `EDU-2024-00000${index + 1}`,
      school,
      academic_year: year,
      classroom,
      student: child,
      installment: installment.id,
      amount: index === 0 ? 60_000 : 35_000,
      payment_method: 'CASH',
      note: '',
      status: 'VALID',
      paid_at: `${installment.due_date}T09:00:00Z`,
      recorded_by_name: 'Alice Ebongue',
      cancelled_at: null,
      cancelled_by_name: null,
      cancellation_reason: null,
    }),
  )
}
