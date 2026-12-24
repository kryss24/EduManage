import { http, HttpResponse } from 'msw'
import type {
  PaymentInstallmentStatusDto,
  PaymentMethod,
  PaymentReceiptDetailDto,
  PaymentTransactionDto,
  StudentTuitionDetailDto,
  StudentTuitionSummaryDto,
} from '../../api/types/payments'
import {
  classifyInstallmentStatus,
  classifyOverallTuitionStatus,
  getLocalDateInTimezone,
} from '../../utils/paymentStatus'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import {
  applySort,
  paginate,
  requireFeatureAccess,
  validateOrdering,
} from '../helpers'
import type { MockPaymentRecord, MockUserRecord } from '../seed'
import { getMockSchoolSettings } from '../schoolSettings'

const VALID_METHODS: ReadonlySet<PaymentMethod> = new Set([
  'CASH',
  'MOBILE_MONEY',
  'BANK_TRANSFER',
  'CHECK',
])

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function getGuardianChildStudentIds(user: MockUserRecord, schoolId: string): Set<string> {
  const guardianIds = new Set(
    mockDb.guardians
      .filter((g) => g.school === schoolId && g.user === user.id)
      .map((g) => g.id),
  )
  return new Set(
    mockDb.studentGuardians
      .filter((sg) => sg.school === schoolId && guardianIds.has(sg.guardian))
      .map((sg) => sg.student),
  )
}

export function serializePayment(record: MockPaymentRecord): PaymentTransactionDto {
  const year = mockDb.years.find((y) => y.id === record.academic_year)
  const student = mockDb.students.find((s) => s.id === record.student)
  const classroom = mockDb.classrooms.find((c) => c.id === record.classroom)
  const feeConfig = mockDb.feeConfigs.find(
    (fc) =>
      fc.school === record.school &&
      fc.classroom === record.classroom &&
      fc.academic_year === record.academic_year,
  )
  const installment = feeConfig?.installments.find((i) => i.id === record.installment)

  return {
    id: record.id,
    receipt_number: record.receipt_number,
    entry_type: 'INCOME',
    school: record.school,
    academic_year: record.academic_year,
    academic_year_label: year?.label ?? classroom?.academic_year_label ?? '',
    student: record.student,
    student_matricule: student?.matricule ?? '',
    student_name: student ? `${student.first_name} ${student.last_name}`.trim() : '',
    classroom: record.classroom,
    classroom_name: classroom?.name ?? '',
    installment: record.installment,
    installment_label: installment?.label ?? 'Tranche',
    amount: record.amount,
    payment_method: record.payment_method,
    note: record.note,
    status: record.status,
    paid_at: record.paid_at,
    recorded_by_name: record.recorded_by_name,
    cancelled_at: record.cancelled_at,
    cancelled_by_name: record.cancelled_by_name,
    cancellation_reason: record.cancellation_reason,
  }
}

export function resolveSchoolYearId(schoolId: string, requestedYearId: string | null): string | null {
  const schoolYears = mockDb.years.filter((y) => y.school === schoolId)
  if (requestedYearId) {
    return schoolYears.find((y) => y.id === requestedYearId)?.id ?? null
  }
  return (
    schoolYears.find((y) => y.is_active)?.id ??
    schoolYears.slice().sort((a, b) => b.start_date.localeCompare(a.start_date))[0]?.id ??
    null
  )
}

export function computeStudentTuition(
  schoolId: string,
  studentId: string,
  academicYearId: string,
): StudentTuitionDetailDto | null {
  const school = mockDb.schools.find((s) => s.id === schoolId)
  const student = mockDb.students.find((s) => s.id === studentId && s.school === schoolId)
  const year = mockDb.years.find((y) => y.id === academicYearId && y.school === schoolId)
  if (!school || !student || !year) return null

  const enrollment = mockDb.enrollments.find(
    (e) => e.school === schoolId && e.student === studentId && e.academic_year === year.id,
  )
  const classroom = enrollment
    ? mockDb.classrooms.find((c) => c.id === enrollment.classroom && c.school === schoolId)
    : undefined

  if (!classroom) return null

  const referenceDate = getLocalDateInTimezone(school.timezone)
  const { overdue_grace_days } = getMockSchoolSettings(schoolId)
  const feeConfig = mockDb.feeConfigs.find(
    (fc) =>
      fc.school === schoolId &&
      fc.classroom === classroom.id &&
      fc.academic_year === year.id,
  )

  const studentPayments = mockDb.payments
    .filter(
      (p) =>
        p.school === schoolId &&
        p.student === studentId &&
        p.academic_year === year.id,
    )
    .slice()
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))

  if (!feeConfig) {
    return {
      student: student.id,
      matricule: student.matricule,
      first_name: student.first_name,
      last_name: student.last_name,
      classroom: classroom.id,
      classroom_name: classroom.name,
      academic_year: year.id,
      academic_year_label: year.label,
      is_year_archived: year.is_archived,
      school_name: school.name,
      school_timezone: school.timezone,
      reference_date: referenceDate,
      has_fee_config: false,
      total_due: 0,
      total_paid: 0,
      total_remaining: 0,
      overall_status: 'UNCONFIGURED',
      installments: [],
      payments: studentPayments.map(serializePayment),
    }
  }

  const installments: PaymentInstallmentStatusDto[] = feeConfig.installments
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((inst) => {
      const paidAmount = studentPayments
        .filter((p) => p.status === 'VALID' && p.installment === inst.id)
        .reduce((sum, p) => sum + p.amount, 0)
      const remainingAmount = Math.max(0, inst.amount - paidAmount)
      return {
        id: inst.id,
        order: inst.order,
        label: inst.label,
        due_date: inst.due_date,
        amount: inst.amount,
        paid_amount: paidAmount,
        remaining_amount: remainingAmount,
        status: classifyInstallmentStatus(
          inst.amount,
          paidAmount,
          addDays(inst.due_date, overdue_grace_days),
          referenceDate,
        ),
      }
    })

  const totalDue = feeConfig.total_amount
  const totalPaid = installments.reduce((sum, inst) => sum + inst.paid_amount, 0)
  const totalRemaining = Math.max(0, totalDue - totalPaid)

  return {
    student: student.id,
    matricule: student.matricule,
    first_name: student.first_name,
    last_name: student.last_name,
    classroom: classroom.id,
    classroom_name: classroom.name,
    academic_year: year.id,
    academic_year_label: year.label,
    is_year_archived: year.is_archived,
    school_name: school.name,
    school_timezone: school.timezone,
    reference_date: referenceDate,
    has_fee_config: true,
    total_due: totalDue,
    total_paid: totalPaid,
    total_remaining: totalRemaining,
    overall_status: classifyOverallTuitionStatus(
      true,
      totalPaid,
      totalRemaining,
      installments.map((i) => i.status),
    ),
    installments,
    payments: studentPayments.map(serializePayment),
  }
}

export const paymentHandlers = [
  http.get('/api/payments/summary/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    if (auth.user.role === 'PARENT') {
      return HttpResponse.json(
        { detail: "Accès réservé au personnel administratif et comptable." },
        { status: 403 },
      )
    }

    const school = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const url = new URL(request.url)
    const yearParam = url.searchParams.get('academic_year')
    const classroomParam = url.searchParams.get('classroom')

    const academicYearId = resolveSchoolYearId(auth.schoolId, yearParam)
    if (yearParam && !academicYearId) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }

    if (classroomParam) {
      const cls = mockDb.classrooms.find(
        (c) => c.id === classroomParam && c.school === auth.schoolId,
      )
      if (!cls) {
        return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
      }
    }

    const referenceDate = getLocalDateInTimezone(school.timezone)
    const referenceMonth = referenceDate.slice(0, 7)

    const yearPayments = mockDb.payments.filter(
      (p) =>
        p.school === auth.schoolId &&
        (!academicYearId || p.academic_year === academicYearId) &&
        (!classroomParam || p.classroom === classroomParam),
    )

    let todayCollected = 0
    let monthCollected = 0
    let activeCount = 0
    let cancelledCount = 0

    for (const p of yearPayments) {
      if (p.status === 'CANCELLED') {
        cancelledCount += 1
        continue
      }
      activeCount += 1
      const localDay = getLocalDateInTimezone(school.timezone, new Date(p.paid_at))
      if (localDay === referenceDate) {
        todayCollected += p.amount
      }
      if (localDay.slice(0, 7) === referenceMonth) {
        monthCollected += p.amount
      }
    }

    const targetEnrollments = mockDb.enrollments.filter(
      (e) =>
        e.school === auth.schoolId &&
        (!academicYearId || e.academic_year === academicYearId) &&
        (!classroomParam || e.classroom === classroomParam),
    )

    let totalExpected = 0
    let totalCollected = 0
    let totalRemaining = 0

    for (const enr of targetEnrollments) {
      const status = computeStudentTuition(auth.schoolId, enr.student, enr.academic_year)
      if (status && status.has_fee_config) {
        totalExpected += status.total_due
        totalCollected += status.total_paid
        totalRemaining += status.total_remaining
      }
    }

    const collectionRate =
      totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0

    const availableYears = mockDb.years
      .filter((y) => y.school === auth.schoolId)
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((y) => ({
        id: y.id,
        label: y.label,
        is_active: y.is_active,
        is_archived: y.is_archived,
      }))

    const classrooms = mockDb.classrooms
      .filter((c) => c.school === auth.schoolId && (!academicYearId || c.academic_year === academicYearId))
      .map((c) => ({
        id: c.id,
        name: c.name,
        level_name: c.level_name,
        academic_year: c.academic_year,
        level_order: mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
      }))
      .sort((a, b) =>
        a.level_order !== b.level_order ? a.level_order - b.level_order : a.name.localeCompare(b.name, 'fr'),
      )
      .map(({ id, name, level_name, academic_year }) => ({
        id,
        name,
        level_name,
        academic_year,
      }))

    const monthExpenses = mockDb.salaryPayments
      .filter((sp) => sp.school === auth.schoolId)
      .filter(
        (sp) =>
          getLocalDateInTimezone(school.timezone, new Date(sp.paid_at)).slice(0, 7) ===
          referenceMonth,
      )
      .reduce((sum, sp) => sum + sp.amount, 0)

    return HttpResponse.json({
      academic_year: academicYearId,
      available_years: availableYears,
      classrooms,
      school_timezone: school.timezone,
      reference_date: referenceDate,
      today_collected: todayCollected,
      month_collected: monthCollected,
      month_expenses: monthExpenses,
      total_expected: totalExpected,
      total_collected: totalCollected,
      total_remaining: totalRemaining,
      collection_rate: collectionRate,
      active_payments_count: activeCount,
      cancelled_payments_count: cancelledCount,
    })
  }),

  http.get('/api/payments/students/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    if (auth.user.role === 'PARENT') {
      return HttpResponse.json(
        { detail: "Accès réservé au personnel administratif et comptable." },
        { status: 403 },
      )
    }

    const school = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const url = new URL(request.url)
    const yearParam = url.searchParams.get('academic_year')
    const classroomParam = url.searchParams.get('classroom')
    const statusParam = url.searchParams.get('status')
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase()

    const academicYearId = resolveSchoolYearId(auth.schoolId, yearParam)
    if (yearParam && !academicYearId) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }

    if (classroomParam) {
      const cls = mockDb.classrooms.find(
        (c) => c.id === classroomParam && c.school === auth.schoolId,
      )
      if (!cls) {
        return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
      }
    }

    const enrollments = mockDb.enrollments.filter(
      (e) =>
        e.school === auth.schoolId &&
        (!academicYearId || e.academic_year === academicYearId) &&
        (!classroomParam || e.classroom === classroomParam),
    )

    let items: StudentTuitionSummaryDto[] = enrollments
      .map((enr) => computeStudentTuition(auth.schoolId, enr.student, enr.academic_year))
      .filter((item): item is StudentTuitionDetailDto => Boolean(item))
      .map((detail) => ({
        student: detail.student,
        matricule: detail.matricule,
        first_name: detail.first_name,
        last_name: detail.last_name,
        classroom: detail.classroom,
        classroom_name: detail.classroom_name,
        has_fee_config: detail.has_fee_config,
        total_due: detail.total_due,
        total_paid: detail.total_paid,
        total_remaining: detail.total_remaining,
        overall_status: detail.overall_status,
        overdue_installments_count: detail.installments.filter((i) => i.status === 'OVERDUE')
          .length,
      }))

    if (statusParam) {
      items = items.filter((item) => item.overall_status === statusParam)
    }

    if (search) {
      items = items.filter(
        (item) =>
          `${item.last_name} ${item.first_name}`.toLowerCase().includes(search) ||
          `${item.first_name} ${item.last_name}`.toLowerCase().includes(search) ||
          item.matricule.toLowerCase().includes(search) ||
          item.classroom_name.toLowerCase().includes(search),
      )
    }

    items.sort((a, b) => {
      const ln = a.last_name.localeCompare(b.last_name, 'fr')
      return ln !== 0 ? ln : a.first_name.localeCompare(b.first_name, 'fr')
    })

    const paginated = paginate(items, url)

    const availableYears = mockDb.years
      .filter((y) => y.school === auth.schoolId)
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((y) => ({
        id: y.id,
        label: y.label,
        is_active: y.is_active,
        is_archived: y.is_archived,
      }))

    const classrooms = mockDb.classrooms
      .filter((c) => c.school === auth.schoolId && (!academicYearId || c.academic_year === academicYearId))
      .map((c) => ({
        id: c.id,
        name: c.name,
        level_name: c.level_name,
        academic_year: c.academic_year,
        level_order: mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
      }))
      .sort((a, b) =>
        a.level_order !== b.level_order ? a.level_order - b.level_order : a.name.localeCompare(b.name, 'fr'),
      )
      .map(({ id, name, level_name, academic_year }) => ({
        id,
        name,
        level_name,
        academic_year,
      }))

    return HttpResponse.json({
      ...paginated,
      academic_year: academicYearId,
      available_years: availableYears,
      classrooms,
      reference_date: getLocalDateInTimezone(school.timezone),
    })
  }),

  http.get('/api/payments/students/:studentId/status/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    const student = mockDb.students.find(
      (s) => s.id === params.studentId && s.school === auth.schoolId,
    )
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'PARENT') {
      const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
      if (!children.has(student.id)) {
        return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
      }
    }

    const url = new URL(request.url)
    const yearParam = url.searchParams.get('academic_year')
    const academicYearId = resolveSchoolYearId(auth.schoolId, yearParam)
    if (!academicYearId) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }

    const detail = computeStudentTuition(auth.schoolId, student.id, academicYearId)
    if (!detail) {
      return HttpResponse.json(
        { detail: "Aucune inscription trouvée pour cet élève sur l'année demandée." },
        { status: 404 },
      )
    }

    return HttpResponse.json(detail)
  }),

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
          { detail: "Un parent ne peut consulter que les paiements de ses propres enfants." },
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

  http.post('/api/payments/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'E')
    if ('error' in auth) return auth.error

    const idempotencyKey = (request.headers.get('Idempotency-Key') ?? '').trim()
    if (!idempotencyKey) {
      return HttpResponse.json(
        { detail: "L'en-tête Idempotency-Key est obligatoire pour enregistrer un paiement." },
        { status: 400 },
      )
    }

    const body = (await request.json()) as {
      student?: string
      installment?: string
      amount?: unknown
      payment_method?: PaymentMethod
      note?: string
    }

    const studentId = body.student ?? ''
    const installmentId = body.installment ?? ''
    const paymentMethod = body.payment_method
    const note = (body.note ?? '').trim()
    const payloadHash = JSON.stringify({
      student: studentId,
      installment: installmentId,
      amount: body.amount,
      payment_method: paymentMethod,
      note,
    })

    const scopedKey = `${auth.schoolId}:${idempotencyKey}`
    const existingIdem = mockDb.paymentIdempotencyRecords.get(scopedKey)
    if (existingIdem) {
      if (existingIdem.payloadHash !== payloadHash) {
        return HttpResponse.json(
          {
            code: 'idempotency_conflict',
            detail: "Cette clé d'idempotence a déjà été utilisée pour un autre paiement.",
          },
          { status: 409 },
        )
      }
      const existingPayment = mockDb.payments.find((p) => p.id === existingIdem.paymentId)
      if (existingPayment) {
        return HttpResponse.json(serializePayment(existingPayment), { status: 200 })
      }
    }

    const student = mockDb.students.find((s) => s.id === studentId && s.school === auth.schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const targetFeeConfig = mockDb.feeConfigs.find(
      (fc) =>
        fc.school === auth.schoolId && fc.installments.some((inst) => inst.id === installmentId),
    )
    if (!targetFeeConfig) {
      return HttpResponse.json(
        {
          code: 'fee_config_missing',
          detail: "Tranche ou configuration de pension introuvable pour cette école.",
        },
        { status: 409 },
      )
    }

    const enrollment = mockDb.enrollments.find(
      (e) =>
        e.school === auth.schoolId &&
        e.student === student.id &&
        e.classroom === targetFeeConfig.classroom &&
        e.academic_year === targetFeeConfig.academic_year,
    )
    if (!enrollment) {
      return HttpResponse.json(
        { student: ["Cet élève n'est pas inscrit dans la classe de cette tranche."] },
        { status: 400 },
      )
    }

    const year = mockDb.years.find((y) => y.id === targetFeeConfig.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          code: 'year_archived',
          detail: 'Année scolaire archivée : encaissement impossible.',
        },
        { status: 409 },
      )
    }

    if (!paymentMethod || !VALID_METHODS.has(paymentMethod)) {
      return HttpResponse.json(
        { payment_method: ['Mode de paiement invalide.'] },
        { status: 400 },
      )
    }

    if (!getMockSchoolSettings(auth.schoolId).accepted_payment_methods.includes(paymentMethod)) {
      return HttpResponse.json(
        { payment_method: ['Ce mode de paiement n’est pas accepté par l’école.'] },
        { status: 400 },
      )
    }

    const installment = targetFeeConfig.installments.find((i) => i.id === installmentId)!
    const alreadyPaid = mockDb.payments
      .filter(
        (p) =>
          p.school === auth.schoolId &&
          p.student === student.id &&
          p.installment === installment.id &&
          p.status === 'VALID',
      )
      .reduce((sum, p) => sum + p.amount, 0)
    const remaining = Math.max(0, installment.amount - alreadyPaid)

    if (remaining === 0) {
      return HttpResponse.json(
        {
          code: 'installment_already_paid',
          detail: 'Cette tranche est déjà entièrement soldée.',
        },
        { status: 409 },
      )
    }

    if (
      typeof body.amount !== 'number' ||
      !Number.isInteger(body.amount) ||
      body.amount <= 0
    ) {
      return HttpResponse.json(
        { amount: ['Le montant doit être un entier strictement positif en FCFA.'] },
        { status: 400 },
      )
    }

    if (body.amount > remaining) {
      return HttpResponse.json(
        {
          amount: [
            `Le montant (${body.amount} FCFA) dépasse le reste à payer sur cette tranche (${remaining} FCFA).`,
          ],
        },
        { status: 400 },
      )
    }

    const nowIso = new Date().toISOString()
    const receiptYear = Number(nowIso.slice(0, 4)) || 2026
    const counterKey = `${auth.schoolId}:${receiptYear}`
    const nextSeq = (mockDb.paymentReceiptCounterBySchoolYear.get(counterKey) ?? 0) + 1
    mockDb.paymentReceiptCounterBySchoolYear.set(counterKey, nextSeq)
    const receiptNumber = `EDU-${receiptYear}-${String(nextSeq).padStart(6, '0')}`

    const created: MockPaymentRecord = {
      id: nextMockUuid('d0000000'),
      receipt_number: receiptNumber,
      school: auth.schoolId,
      academic_year: targetFeeConfig.academic_year,
      classroom: targetFeeConfig.classroom,
      student: student.id,
      installment: installment.id,
      amount: body.amount,
      payment_method: paymentMethod,
      note,
      status: 'VALID',
      paid_at: nowIso,
      recorded_by_name: `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email,
      cancelled_at: null,
      cancelled_by_name: null,
      cancellation_reason: null,
    }

    mockDb.payments.push(created)
    mockDb.feeConfigsWithPayments.add(targetFeeConfig.id)
    mockDb.studentsWithDependencies.add(student.id)
    mockDb.paymentIdempotencyRecords.set(scopedKey, {
      payloadHash,
      paymentId: created.id,
    })

    return HttpResponse.json(serializePayment(created), { status: 201 })
  }),

  http.post('/api/payments/:paymentId/cancel/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'A')
    if ('error' in auth) return auth.error

    const record = mockDb.payments.find(
      (p) => p.id === params.paymentId && p.school === auth.schoolId,
    )
    if (!record) {
      return HttpResponse.json({ detail: 'Paiement introuvable.' }, { status: 404 })
    }

    const year = mockDb.years.find((y) => y.id === record.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          code: 'year_archived',
          detail: 'Année scolaire archivée : annulation impossible.',
        },
        { status: 409 },
      )
    }

    if (record.status === 'CANCELLED') {
      return HttpResponse.json(
        {
          code: 'payment_already_cancelled',
          detail: 'Ce paiement a déjà été annulé.',
        },
        { status: 409 },
      )
    }

    const body = (await request.json()) as { reason?: string }
    const reason = (body.reason ?? '').trim()
    if (reason.length < 3) {
      return HttpResponse.json(
        { reason: ["Le motif d'annulation est obligatoire (au moins 3 caractères)."] },
        { status: 400 },
      )
    }

    record.status = 'CANCELLED'
    record.cancelled_at = new Date().toISOString()
    record.cancelled_by_name = `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email
    record.cancellation_reason = reason

    return HttpResponse.json(serializePayment(record))
  }),
]
