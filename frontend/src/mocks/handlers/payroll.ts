import { http, HttpResponse } from 'msw'
import type { HourDecisionInput, HourStatus } from '../../api/types/payroll'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'
import {
  describeHour,
  hasHourlyPay,
  inMonth,
  isTracked,
  latestFirst,
  ownHour,
  paysHoursOf,
  recordHours,
  statementsOf,
  summaryOf,
  thisMonth,
  validPayment,
} from '../payroll'
import { payslipOf } from '../payslip'
import { getMockSchoolSettings } from '../schoolSettings'
import type { MockTeacherRecord, MockUserRecord } from '../seed'
import type { MockHourRecord } from '../seed/payroll'
import { fullName } from './attendance'
import { findOwnTeacher } from './ownSalaries'
import { invalid, notFound, refuse } from './timetable'

interface Context {
  school: string
  user: MockUserRecord
  month: string
  hours: MockHourRecord[]
  id: string
  request: Request
}

const byName = (a: MockTeacherRecord, b: MockTeacherRecord) =>
  a.last_name.localeCompare(b.last_name, 'fr')

const denied = (detail: string, code: string) =>
  HttpResponse.json({ detail, code }, { status: 403 })

const monthOf = (request: Request) => new URL(request.url).searchParams.get('month') || thisMonth()

function route(
  method: 'get' | 'post' | 'put' | 'delete',
  path: string,
  run: (context: Context) => Response | Promise<Response>,
) {
  const isDecision = method !== 'get'
  return http[method](`/api/payroll/${path}`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'teacher_salaries', isDecision ? 'A' : 'L')
    if ('error' in auth) return auth.error
    const { schoolId: school, user } = auth
    const month = monthOf(request)
    if (path !== 'payslip/') {
      if (!hasHourlyPay(school)) {
        return denied(
          "L'offre de l'école n'inclut pas la paie à l'heure.",
          'plan_feature_unavailable',
        )
      }
      if (isDecision && user.role !== 'SCHOOL_ADMIN') {
        return denied("Seule la direction de l'école peut décider.", 'direction_only')
      }
      if (!isDecision && !isTracked(school, month)) {
        return refuse(
          "Le pointage des enseignants n'était pas en route ce mois-là.",
          'check_in_disabled',
        )
      }
    }
    const hours = recordHours(school)
    return run({ school, user, month, hours, id: String(params.id ?? ''), request })
  })
}

const findTeacher = (school: string, id: string) =>
  mockDb.teachers.find((t) => t.school === school && t.id === id)

const done = () => new HttpResponse(null, { status: 204 })

async function decide({ hours, user, request }: Context) {
  const input = (await request.json()) as HourDecisionInput
  const reason = input.reason?.trim() ?? ''
  if (input.status === 'REJECTED' && !reason) {
    return invalid('reason', 'Indiquez le motif du rejet.')
  }
  const chosen = hours.filter((hour) => input.hours.includes(hour.id))
  if (chosen.length !== new Set(input.hours).size) return notFound()
  if (chosen.some((hour) => hour.salary)) {
    return refuse(
      'Ce cours a déjà été payé : il se corrige avec le prochain salaire.',
      'hour_already_paid',
    )
  }
  const isDecided = input.status !== 'PENDING'
  const status: HourStatus = input.status
  for (const hour of chosen) {
    Object.assign(hour, {
      status,
      reason: status === 'REJECTED' ? reason : '',
      decided_by: isDecided ? fullName(user) : null,
      decided_at: isDecided ? new Date().toISOString() : null,
    })
  }
  return done()
}

async function correct({ hours, id, request }: Context) {
  const hour = hours.find((row) => row.id === id)
  if (!hour) return notFound()
  const { reason } = (await request.json()) as { reason: string }
  if (!reason.trim()) return invalid('reason', 'Ce champ est obligatoire.')
  if (!hour.salary) return refuse("Ce cours n'est pas encore payé.", 'hour_not_paid')
  if (hour.correction) return refuse('Ce cours est déjà corrigé.', 'already_corrected')
  const line = mockDb.salaryPayments
    .find((p) => p.id === hour.salary)
    ?.lines?.find(({ kind }) => kind === 'HOURS' || kind === 'LATE_HOURS')
  const teacher = mockDb.teachers.find((t) => t.id === hour.teacher)!
  hour.correction = {
    minutes: hour.status === 'VALIDATED' ? -hour.minutes : hour.minutes,
    rate: line?.rate ?? teacher.hourly_rate ?? 0,
    reason: reason.trim(),
    salary: null,
  }
  return done()
}

async function deduct({ school, id, request }: Context) {
  const teacher = findTeacher(school, id)
  if (!teacher) return notFound()
  const { month, amount, reason } = (await request.json()) as {
    month: string
    amount: number
    reason: string
  }
  if (amount && !reason.trim()) return invalid('reason', 'Indiquez le motif de la retenue.')
  if (!getMockSchoolSettings(school).suggest_deductions) {
    return refuse('Les retenues ne sont pas activées dans les paramètres.', 'deductions_disabled')
  }
  if (!teacher.monthly_salary) {
    return refuse('Une retenue demande un enseignant à salaire mensuel.', 'no_monthly_salary')
  }
  if (amount >= teacher.monthly_salary) {
    return invalid('amount', 'La retenue doit rester sous le salaire.')
  }
  if (validPayment(id, month)) {
    return refuse('Le salaire de ce mois est déjà payé.', 'salary_already_paid')
  }
  const { deductions } = mockDb.payroll!
  const kept = deductions.find((d) => d.teacher === id && d.month === month)
  if (kept) Object.assign(kept, { amount, reason })
  else deductions.push({ teacher: id, month, amount, reason })
  return HttpResponse.json(statementsOf(school, month).find((row) => row.teacher === id))
}

export const payrollHandlers = [
  route('get', 'hours/', ({ school, month, hours }) => {
    const teachers = mockDb.teachers
      .filter((t) => t.school === school)
      .filter(
        (t) =>
          (t.contract_type === 'HOURLY' && t.is_active) ||
          hours.filter(inMonth(month)).some((h) => h.teacher === t.id),
      )
      .sort(byName)
    return HttpResponse.json({
      month,
      teachers: teachers.map((t) => summaryOf(t, month, hours)),
    })
  }),
  route('get', 'teachers/:id/hours/', ({ school, id, month, hours }) => {
    const teacher = findTeacher(school, id)
    if (!teacher) return notFound()
    const own = hours.filter((h) => h.teacher === id).filter(inMonth(month))
    return HttpResponse.json({
      month,
      summary: summaryOf(teacher, month, hours),
      hours: own.sort(latestFirst).map(describeHour),
    })
  }),
  route('post', 'hours/decide/', decide),
  route('post', 'corrections/:id/', correct),
  route('delete', 'corrections/:id/', ({ hours, id }) => {
    const hour = hours.find((row) => row.id === id)
    if (!hour) return notFound()
    if (!hour.correction) return refuse("Ce cours n'a pas de correction.", 'not_corrected')
    if (hour.correction.salary) {
      return refuse('Cette correction a déjà été payée.', 'hour_already_paid')
    }
    hour.correction = null
    return done()
  }),
  route('get', 'permanents/', ({ school, month }) =>
    HttpResponse.json({
      month,
      suggests_deductions: getMockSchoolSettings(school).suggest_deductions,
      teachers: statementsOf(school, month),
    }),
  ),
  route('put', 'teachers/:id/deduction/', deduct),
  route('get', 'payslip/', ({ school, month, request }) => {
    const teacher = findTeacher(school, new URL(request.url).searchParams.get('teacher') ?? '')
    return teacher ? HttpResponse.json(payslipOf(teacher, month)) : notFound()
  }),

  http.get('/api/teachers/me/hours/', async ({ request }) => {
    const found = await findOwnTeacher(request)
    if ('error' in found) return found.error
    const { teacher } = found
    const month = monthOf(request)
    if (!teacher || !paysHoursOf(teacher, month)) {
      return HttpResponse.json({ month, summary: null, hours: [] })
    }
    const hours = recordHours(teacher.school)
    const own = hours.filter((h) => h.teacher === teacher.id).filter(inMonth(month))
    return HttpResponse.json({
      month,
      summary: summaryOf(teacher, month, hours),
      hours: own.sort(latestFirst).map(ownHour),
    })
  }),
]
