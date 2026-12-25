import { http, HttpResponse } from 'msw'
import type { PaymentTransactionDto, PaymentReceiptDetailDto } from '../../../api/types/payments'
import { getLocalDateInTimezone } from '../../../utils/paymentStatus'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess, validateOrdering, applySort, paginate } from '../../helpers'
import { getMockSchoolSettings } from '../../schoolSettings'
import { getGuardianChildStudentIds, serializePayment } from './helpers'

export const paymentLedgerHandlers = [
  http.get('/api/payments/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const ordering = validateOrdering(url, ['paid_at', 'amount'])
    if (ordering instanceof Response) return ordering

    const academicYear = url.searchParams.get('academic_year')
    const classroom = url.searchParams.get('classroom')
    const student = url.searchParams.get('student')
    const status = url.searchParams.get('status')
    const entryType = url.searchParams.get('entry_type')
    const dateFrom = url.searchParams.get('date_from')
    const dateTo = url.searchParams.get('date_to')
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase()

    if (auth.user.role === 'PARENT') {
      const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
      if (!student || !children.has(student)) {
        return HttpResponse.json(
          { detail: 'Un parent ne peut consulter que les paiements de ses propres enfants.' },
          { status: student ? 404 : 403 },
        )
      }
    }

    const school = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const incomeRows = mockDb.payments
      .filter((p) => p.school === auth.schoolId)
      .map(serializePayment)

    const activeYear = mockDb.years.find((y) => y.school === auth.schoolId && y.is_active)
    const salaryRows: PaymentTransactionDto[] =
      !student && !classroom
        ? mockDb.salaryPayments
            .filter((sp) => sp.school === auth.schoolId)
            .map((sp) => {
              const teacher = mockDb.teachers.find((t) => t.id === sp.teacher)
              return {
                id: sp.id,
                receipt_number: sp.reference,
                entry_type: 'EXPENSE' as const,
                school: sp.school,
                academic_year: activeYear?.id ?? '',
                academic_year_label: activeYear?.label ?? '',
                student: '',
                student_matricule: teacher?.language_section ?? 'ENS',
                student_name: teacher
                  ? `${teacher.first_name} ${teacher.last_name}`.trim()
                  : 'Enseignant',
                classroom: '',
                classroom_name: 'Salaires',
                installment: '',
                installment_label: `Salaire ${sp.month}`,
                amount: sp.amount,
                payment_method: sp.payment_method,
                note: sp.note,
                status: 'VALID' as const,
                paid_at: sp.paid_at,
                recorded_by_name: sp.recorded_by_name,
                cancelled_at: null,
                cancelled_by_name: null,
                cancellation_reason: null,
              }
            })
        : []

    let rows = [...incomeRows, ...salaryRows]

    if (entryType === 'INCOME' || entryType === 'EXPENSE') {
      rows = rows.filter((r) => (r.entry_type ?? 'INCOME') === entryType)
    }

    if (academicYear) {
      rows = rows.filter((r) => !r.academic_year || r.academic_year === academicYear)
    }
    if (classroom) {
      rows = rows.filter((r) => r.classroom === classroom)
    }
    if (student) {
      rows = rows.filter((r) => r.student === student)
    }
    if (status === 'VALID' || status === 'CANCELLED') {
      rows = rows.filter((r) => r.status === status)
    }
    if (dateFrom) {
      rows = rows.filter(
        (r) => getLocalDateInTimezone(school.timezone, new Date(r.paid_at)) >= dateFrom,
      )
    }
    if (dateTo) {
      rows = rows.filter(
        (r) => getLocalDateInTimezone(school.timezone, new Date(r.paid_at)) <= dateTo,
      )
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          r.student_name.toLowerCase().includes(search) ||
          r.student_matricule.toLowerCase().includes(search) ||
          r.receipt_number.toLowerCase().includes(search) ||
          r.installment_label.toLowerCase().includes(search) ||
          r.note.toLowerCase().includes(search),
      )
    }

    const sorted = applySort(rows, ordering ?? '-paid_at', {
      paid_at: (r) => r.paid_at,
      amount: (r) => r.amount,
    })

    return HttpResponse.json(paginate(sorted, url))
  }),

  http.get('/api/payments/:paymentId/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    const record = mockDb.payments.find(
      (p) => p.id === params.paymentId && p.school === auth.schoolId,
    )
    if (!record) {
      return HttpResponse.json({ detail: 'Paiement introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'PARENT') {
      const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
      if (!children.has(record.student)) {
        return HttpResponse.json({ detail: 'Paiement introuvable.' }, { status: 404 })
      }
    }

    const school = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const settings = getMockSchoolSettings(auth.schoolId)
    const receipt: PaymentReceiptDetailDto = {
      ...serializePayment(record),
      school_name: school.name,
      school_city: school.city,
      school_address: settings.address,
      school_phone: settings.phone,
      receipt_footer: settings.receipt_footer,
      school_timezone: school.timezone,
    }
    return HttpResponse.json(receipt)
  }),
]
