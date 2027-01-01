import { http, HttpResponse } from 'msw'
import type { PaymentMethod } from '../../api/types/payments'
import type { SalaryPaymentDto, TeacherSalarySummaryDto } from '../../api/types/salaries'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import { MIN_CANCEL_REASON } from '../../utils/paymentStatus'
import { paginate, requireFeatureAccess } from '../helpers'
import { recordHours } from '../payroll'
import { agreedPay, payslipOf, release, settle } from '../payslip'
import type { MockSalaryPaymentRecord } from '../seed'
import { refuse } from './timetable'

const VALID_METHODS: ReadonlySet<PaymentMethod> = new Set([
  'CASH',
  'MOBILE_MONEY',
  'BANK_TRANSFER',
  'CHECK',
])

function serializeSalaryPayment(record: MockSalaryPaymentRecord): SalaryPaymentDto {
  const teacher = mockDb.teachers.find((t) => t.id === record.teacher)
  return {
    id: record.id,
    reference: record.reference,
    school: record.school,
    teacher: record.teacher,
    teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : 'Enseignant',
    month: record.month,
    amount: record.amount,
    payment_method: record.payment_method,
    note: record.note,
    status: record.status,
    paid_at: record.paid_at,
    recorded_by_name: record.recorded_by_name,
    cancelled_at: record.cancelled_at ?? null,
    cancelled_by_name: record.cancelled_by_name ?? null,
    cancellation_reason: record.cancellation_reason ?? null,
    lines: record.lines ?? [],
  }
}

export const salariesHandlers = [
  http.get('/api/salaries/teachers/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teacher_salaries', 'L')
    if ('error' in auth) return auth.error

    recordHours(auth.schoolId)
    const url = new URL(request.url)
    const monthParam = url.searchParams.get('month') || new Date().toISOString().slice(0, 7)
    const statusFilter = url.searchParams.get('status')
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase()

    const schoolTeachers = mockDb.teachers.filter((t) => t.school === auth.schoolId)

    let items: TeacherSalarySummaryDto[] = schoolTeachers.map((t) => {
      const payment = mockDb.salaryPayments.find(
        (sp) =>
          sp.school === auth.schoolId &&
          sp.teacher === t.id &&
          sp.month === monthParam &&
          sp.status === 'VALID',
      )
      return {
        teacher: t.id,
        first_name: t.first_name,
        last_name: t.last_name,
        email: t.email,
        language_section: t.language_section,
        is_active: t.is_active,
        monthly_salary: t.monthly_salary,
        contract_type: t.contract_type ?? 'PERMANENT',
        hourly_rate: t.hourly_rate ?? null,
        month_status: payment ? 'PAID' : 'UNPAID',
        latest_payment: payment
          ? {
              id: payment.id,
              reference: payment.reference,
              month: payment.month,
              amount: payment.amount,
              paid_at: payment.paid_at,
              recorded_by_name: payment.recorded_by_name,
            }
          : null,
      }
    })

    const totalPayroll = items.reduce((sum, item) => sum + (item.monthly_salary ?? 0), 0)
    const paidCount = items.filter((item) => item.month_status === 'PAID').length
    const unpaidCount = items.length - paidCount
    const paidTotalForMonth = items.reduce(
      (sum, item) => sum + (item.latest_payment?.amount ?? 0),
      0,
    )

    if (statusFilter === 'PAID' || statusFilter === 'UNPAID') {
      items = items.filter((i) => i.month_status === statusFilter)
    }
    if (search) {
      items = items.filter(
        (i) =>
          `${i.first_name} ${i.last_name}`.toLowerCase().includes(search) ||
          `${i.last_name} ${i.first_name}`.toLowerCase().includes(search) ||
          i.email.toLowerCase().includes(search),
      )
    }

    items.sort((a, b) => a.last_name.localeCompare(b.last_name, 'fr'))

    return HttpResponse.json({
      ...paginate(items, url),
      month: monthParam,
      total_monthly_payroll: totalPayroll,
      paid_count: paidCount,
      unpaid_count: unpaidCount,
      paid_total_for_month: paidTotalForMonth,
    })
  }),

  http.get('/api/salaries/payments/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teacher_salaries', 'L')
    if ('error' in auth) return auth.error

    recordHours(auth.schoolId)
    const url = new URL(request.url)
    const teacherId = url.searchParams.get('teacher')
    const month = url.searchParams.get('month')

    let rows = mockDb.salaryPayments
      .filter((sp) => sp.school === auth.schoolId)
      .map(serializeSalaryPayment)

    if (teacherId) {
      rows = rows.filter((r) => r.teacher === teacherId)
    }
    if (month) {
      rows = rows.filter((r) => r.month === month)
    }
    rows.sort((a, b) => b.paid_at.localeCompare(a.paid_at))

    return HttpResponse.json(paginate(rows, url))
  }),

  http.post('/api/salaries/payments/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teacher_salaries', 'E')
    if ('error' in auth) return auth.error

    const idempotencyKey = (request.headers.get('Idempotency-Key') ?? '').trim()
    if (!idempotencyKey) {
      return HttpResponse.json(
        { detail: "L'en-tête Idempotency-Key est obligatoire." },
        { status: 400 },
      )
    }

    const body = (await request.json()) as {
      teacher?: string
      month?: string
      amount?: unknown
      payment_method?: PaymentMethod
      note?: string
    }

    const teacherId = body.teacher ?? ''
    const month = (body.month ?? '').trim()
    const paymentMethod = body.payment_method ?? 'BANK_TRANSFER'
    const note = (body.note ?? '').trim()

    const payloadHash = JSON.stringify({
      teacher: teacherId,
      month,
      amount: body.amount,
      payment_method: paymentMethod,
      note,
    })

    const scopedKey = `${auth.schoolId}:${idempotencyKey}`
    const existingIdem = mockDb.salaryIdempotencyRecords.get(scopedKey)
    if (existingIdem) {
      if (existingIdem.payloadHash !== payloadHash) {
        return HttpResponse.json(
          {
            code: 'idempotency_key_reused',
            detail: "Cette clé d'idempotence a déjà été utilisée pour un autre versement.",
          },
          { status: 409 },
        )
      }
      const existingPayment = mockDb.salaryPayments.find((p) => p.id === existingIdem.paymentId)
      if (existingPayment) {
        return HttpResponse.json(serializeSalaryPayment(existingPayment), { status: 200 })
      }
    }

    const teacher = mockDb.teachers.find((t) => t.id === teacherId && t.school === auth.schoolId)
    if (!teacher) {
      return HttpResponse.json({ detail: 'Enseignant introuvable.' }, { status: 404 })
    }
    if (auth.user.role === 'CASHIER' && teacher.user === auth.user.id) {
      return HttpResponse.json(
        { code: 'own_salary', detail: 'La direction enregistre votre propre salaire.' },
        { status: 403 },
      )
    }

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return HttpResponse.json(
        { month: ['Format de mois invalide (attendu : AAAA-MM).'] },
        { status: 400 },
      )
    }

    if (!VALID_METHODS.has(paymentMethod)) {
      return HttpResponse.json(
        { payment_method: ['Mode de paiement invalide.'] },
        { status: 400 },
      )
    }

    if (
      typeof body.amount !== 'number' ||
      !Number.isInteger(body.amount) ||
      body.amount <= 0
    ) {
      return HttpResponse.json(
        { amount: ['Le montant du salaire doit être un entier strictement positif en FCFA.'] },
        { status: 400 },
      )
    }

    const duplicate = mockDb.salaryPayments.find(
      (sp) =>
        sp.school === auth.schoolId &&
        sp.teacher === teacher.id &&
        sp.month === month &&
        sp.status === 'VALID',
    )
    if (duplicate) {
      return HttpResponse.json(
        {
          code: 'salary_already_paid',
          detail: `Le salaire de ${teacher.first_name} ${teacher.last_name} pour ${month} a déjà été payé.`,
        },
        { status: 409 },
      )
    }

    const pay = agreedPay(payslipOf(teacher, month), body.amount)
    if ('code' in pay) return refuse(pay.detail, pay.code)

    const nowIso = new Date().toISOString()
    const yearNumber = Number(nowIso.slice(0, 4)) || 2026
    const counterKey = `${auth.schoolId}:${yearNumber}`
    const nextSeq = (mockDb.salaryReceiptCounterBySchoolYear.get(counterKey) ?? 0) + 1
    mockDb.salaryReceiptCounterBySchoolYear.set(counterKey, nextSeq)

    const record: MockSalaryPaymentRecord = {
      id: nextMockUuid('b1000000'),
      reference: `SAL-${yearNumber}-${String(nextSeq).padStart(6, '0')}`,
      school: auth.schoolId,
      teacher: teacher.id,
      month,
      amount: pay.amount,
      lines: pay.lines,
      payment_method: paymentMethod,
      note: note || `Salaire ${month}`,
      status: 'VALID',
      paid_at: nowIso,
      recorded_by_name: `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email,
    }
    settle(teacher, record)
    mockDb.salaryPayments.push(record)
    mockDb.salaryIdempotencyRecords.set(scopedKey, { payloadHash, paymentId: record.id })

    return HttpResponse.json(serializeSalaryPayment(record), { status: 201 })
  }),

  http.post('/api/salaries/payments/:id/cancel/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teacher_salaries', 'A')
    if ('error' in auth) return auth.error

    const record = mockDb.salaryPayments.find(
      (sp) => sp.id === params.id && sp.school === auth.schoolId,
    )
    if (!record) {
      return HttpResponse.json({ detail: 'Versement introuvable.' }, { status: 404 })
    }
    if (record.status === 'CANCELLED') {
      return HttpResponse.json(
        { code: 'payment_already_cancelled', detail: 'Ce paiement a déjà été annulé.' },
        { status: 409 },
      )
    }
    const reason = (((await request.json()) as { reason?: string }).reason ?? '').trim()
    if (reason.length < MIN_CANCEL_REASON) {
      return HttpResponse.json(
        { reason: [`Le motif doit contenir au moins ${MIN_CANCEL_REASON} caractères.`] },
        { status: 400 },
      )
    }
    const blocked = release(record.id)
    if (blocked) return refuse(blocked.detail, blocked.code)
    record.status = 'CANCELLED'
    record.cancelled_at = new Date().toISOString()
    record.cancelled_by_name =
      `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email
    record.cancellation_reason = reason
    return HttpResponse.json(serializeSalaryPayment(record))
  }),
]
