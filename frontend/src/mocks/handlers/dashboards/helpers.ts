import { HttpResponse } from 'msw'
import type {
  DashboardCashFlowDto,
  DashboardAverageRangeDto,
  DashboardActivityDto,
} from '../../../api/types/dashboards'
import { computeProvisionalWeightedAverage } from '../../../utils/gradeCalculations'
import { mockDb } from '../../db'

const RECENT_ACTIVITIES_LIMIT = 8

const AVERAGE_BOUNDS = [0, 10, 12, 14, 16, 20]

export const TUITION_STATUS_ORDER = [
  'PAID',
  'PARTIAL',
  'PENDING',
  'OVERDUE',
  'UNCONFIGURED',
] as const

const WORKFLOW_ACTION_LABELS = {
  SUBMITTED: 'soumises',
  VALIDATED: 'validées',
  RETURNED: 'renvoyées à corriger',
  PUBLISHED: 'publiées',
} as const

export function forbidden() {
  return HttpResponse.json(
    { detail: "Vous n'avez pas la permission d'effectuer cette action." },
    { status: 403 },
  )
}

export function yearSequences(schoolId: string, yearId: string) {
  return mockDb.sequences
    .filter((s) => s.school === schoolId && s.academic_year === yearId)
    .sort((a, b) => a.number - b.number)
}

/** Moyenne pondérée de chaque élève d'une classe pour une séquence. */
export function studentAverages(classroomId: string, sequenceId: string): Map<string, number> {
  const coefficients = new Map(
    mockDb.subjects.filter((s) => s.classroom === classroomId).map((s) => [s.id, s.coefficient]),
  )
  const byStudent = new Map<string, { value: number; coefficient: number }[]>()
  for (const grade of mockDb.grades) {
    const coefficient = coefficients.get(grade.subject)
    if (grade.sequence !== sequenceId || coefficient === undefined) continue
    const list = byStudent.get(grade.student) ?? []
    list.push({ value: grade.value, coefficient })
    byStudent.set(grade.student, list)
  }
  const averages = new Map<string, number>()
  byStudent.forEach((grades, student) => {
    const average = computeProvisionalWeightedAverage(grades)
    if (average !== null) averages.set(student, average)
  })
  return averages
}

export function countGenders(studentIds: string[]) {
  const ids = new Set(studentIds)
  const students = mockDb.students.filter((s) => ids.has(s.id))
  const girls = students.filter((s) => s.gender === 'F').length
  return { girls_count: girls, boys_count: students.length - girls }
}

/** Entrées et sorties de chaque mois de l'année scolaire, à la date du paiement. */
export function buildCashFlow(
  schoolId: string,
  year: { id: string; start_date: string; end_date: string },
): DashboardCashFlowDto[] {
  const months: string[] = []
  const cursor = new Date(`${year.start_date.slice(0, 7)}-01T00:00:00Z`)
  while (cursor.toISOString().slice(0, 7) <= year.end_date.slice(0, 7)) {
    months.push(cursor.toISOString().slice(0, 7))
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  const total = (rows: { amount: number; paid_at: string }[], month: string) =>
    rows.reduce((sum, r) => sum + (r.paid_at.startsWith(month) ? r.amount : 0), 0)
  const payments = mockDb.payments.filter(
    (p) => p.school === schoolId && p.academic_year === year.id && p.status === 'VALID',
  )
  const salaries = mockDb.salaryPayments.filter(
    (p) => p.school === schoolId && p.status === 'VALID',
  )
  return months.map((month) => ({
    month,
    tuition_collected: total(payments, month),
    salaries_paid: total(salaries, month),
  }))
}

export function buildDistribution(averages: number[]): DashboardAverageRangeDto[] {
  if (averages.length === 0) return []
  return AVERAGE_BOUNDS.slice(1).map((max, i) => {
    const min = AVERAGE_BOUNDS[i]!
    return {
      min,
      max,
      students_count: averages.filter((a) => a >= min && (a < max || max === 20)).length,
    }
  })
}

/** Journal lisible : ni nom d'élève, ni montant. */
export function buildActivities(schoolId: string, yearId: string): DashboardActivityDto[] {
  const className = (id: string) => mockDb.classrooms.find((c) => c.id === id)?.name ?? ''
  const sequences = new Map(yearSequences(schoolId, yearId).map((s) => [s.id, s.number]))
  const activities: DashboardActivityDto[] = []

  for (const workflow of mockDb.gradeWorkflows) {
    const number = sequences.get(workflow.sequence)
    if (workflow.school !== schoolId || number === undefined) continue
    for (const step of workflow.history) {
      activities.push({
        id: step.id,
        label: `Notes de ${className(workflow.classroom)} ${WORKFLOW_ACTION_LABELS[step.action]}, séquence ${number}`,
        actor_name: step.actor_name,
        created_at: step.created_at,
      })
    }
  }

  for (const payment of mockDb.payments) {
    if (payment.school !== schoolId || payment.academic_year !== yearId) continue
    activities.push({
      id: payment.id,
      label: `Paiement de pension enregistré, ${className(payment.classroom)}`,
      actor_name: payment.recorded_by_name,
      created_at: payment.paid_at,
    })
    if (payment.cancelled_at) {
      activities.push({
        id: `${payment.id}-cancelled`,
        label: `Paiement de pension annulé, ${className(payment.classroom)}`,
        actor_name: payment.cancelled_by_name ?? payment.recorded_by_name,
        created_at: payment.cancelled_at,
      })
    }
  }

  return activities
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, RECENT_ACTIVITIES_LIMIT)
}
