import { http, HttpResponse } from 'msw'
import type { StudentTuitionSummaryDto, StudentTuitionDetailDto } from '../../../api/types/payments'
import { getLocalDateInTimezone } from '../../../utils/paymentStatus'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess, paginate } from '../../helpers'
import {
  resolveSchoolYearId,
  computeStudentTuition,
  getGuardianChildStudentIds,
  isReservedToDirection,
} from './helpers'

export const tuitionHandlers = [
  http.get('/api/payments/summary/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    if (auth.user.role === 'PARENT') {
      return HttpResponse.json(
        { detail: 'Accès réservé au personnel administratif et comptable.' },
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
      .filter(
        (c) =>
          c.school === auth.schoolId && (!academicYearId || c.academic_year === academicYearId),
      )
      .map((c) => ({
        id: c.id,
        name: c.name,
        level_name: c.level_name,
        academic_year: c.academic_year,
        level_order: mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
      }))
      .sort((a, b) =>
        a.level_order !== b.level_order
          ? a.level_order - b.level_order
          : a.name.localeCompare(b.name, 'fr'),
      )
      .map(({ id, name, level_name, academic_year }) => ({
        id,
        name,
        level_name,
        academic_year,
      }))

    const monthExpenses = mockDb.salaryPayments
      .filter((sp) => sp.school === auth.schoolId && sp.status === 'VALID')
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
        { detail: 'Accès réservé au personnel administratif et comptable.' },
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
      .filter(
        (c) =>
          c.school === auth.schoolId && (!academicYearId || c.academic_year === academicYearId),
      )
      .map((c) => ({
        id: c.id,
        name: c.name,
        level_name: c.level_name,
        academic_year: c.academic_year,
        level_order: mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
      }))
      .sort((a, b) =>
        a.level_order !== b.level_order
          ? a.level_order - b.level_order
          : a.name.localeCompare(b.name, 'fr'),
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

    return HttpResponse.json({
      ...detail,
      reserved_to_direction: isReservedToDirection(auth.user, auth.schoolId, student.id),
    })
  }),
]
