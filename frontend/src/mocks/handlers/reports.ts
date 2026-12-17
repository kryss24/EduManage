import { http, HttpResponse } from 'msw'
import type { ClassroomRecoveryDto, UnpaidStudentReportItemDto } from '../../api/types/reports'
import { getLocalDateInTimezone } from '../../utils/paymentStatus'
import { applySimulation, mockDb } from '../db'
import { paginate, requireFeatureAccess } from '../helpers'
import { computeStudentTuition, resolveSchoolYearId } from './payments'

function buildUnpaidItems(
  schoolId: string,
  academicYearId: string,
  filters: {
    classroomId?: string | null
    installmentLabel?: string | null
    overdueOnly?: boolean
    search?: string
  },
): {
  items: UnpaidStudentReportItemDto[]
  installmentLabels: string[]
} {
  const enrollments = mockDb.enrollments.filter(
    (e) =>
      e.school === schoolId &&
      e.academic_year === academicYearId &&
      (!filters.classroomId || e.classroom === filters.classroomId),
  )

  const labelSet = new Set<string>()
  const rawItems: UnpaidStudentReportItemDto[] = []

  for (const enr of enrollments) {
    const detail = computeStudentTuition(schoolId, enr.student, enr.academic_year)
    if (!detail || !detail.has_fee_config) continue

    for (const inst of detail.installments) {
      labelSet.add(inst.label)
    }

    if (detail.total_remaining <= 0) continue

    if (filters.installmentLabel) {
      const hasUnpaidLabel = detail.installments.some(
        (inst) => inst.label === filters.installmentLabel && inst.remaining_amount > 0,
      )
      if (!hasUnpaidLabel) continue
    }

    const overdueInstallments = detail.installments.filter((i) => i.status === 'OVERDUE')
    if (filters.overdueOnly && overdueInstallments.length === 0) {
      continue
    }

    const guardianLink = mockDb.studentGuardians.find(
      (sg) => sg.school === schoolId && sg.student === enr.student,
    )
    const guardian = guardianLink
      ? mockDb.guardians.find((g) => g.id === guardianLink.guardian)
      : undefined

    const overdueAmount = overdueInstallments.reduce((sum, i) => sum + i.remaining_amount, 0)
    const unpaidWithDueDates = detail.installments
      .filter((i) => i.remaining_amount > 0)
      .sort((a, b) => a.due_date.localeCompare(b.due_date))

    rawItems.push({
      student: detail.student,
      matricule: detail.matricule,
      student_name: `${detail.last_name} ${detail.first_name}`.trim(),
      classroom: detail.classroom,
      classroom_name: detail.classroom_name,
      guardian_phone: guardian?.phone ?? null,
      total_due: detail.total_due,
      total_paid: detail.total_paid,
      total_remaining: detail.total_remaining,
      overdue_amount: overdueAmount,
      overdue_installments_count: overdueInstallments.length,
      oldest_due_date: unpaidWithDueDates[0]?.due_date ?? null,
      overall_status: detail.overall_status,
    })
  }

  let items = rawItems
  const q = (filters.search ?? '').trim().toLowerCase()
  if (q) {
    items = items.filter(
      (i) =>
        i.student_name.toLowerCase().includes(q) ||
        i.matricule.toLowerCase().includes(q) ||
        i.classroom_name.toLowerCase().includes(q),
    )
  }

  items.sort((a, b) => b.total_remaining - a.total_remaining)

  return {
    items,
    installmentLabels: Array.from(labelSet),
  }
}

export const reportsHandlers = [
  http.get('/api/reports/recovery/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'financial_reports', 'L')
    if ('error' in auth) return auth.error

    const school = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const url = new URL(request.url)
    const yearParam = url.searchParams.get('academic_year')
    const academicYearId = resolveSchoolYearId(auth.schoolId, yearParam)
    if (!academicYearId) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    const year = mockDb.years.find((y) => y.id === academicYearId)!

    const yearClassrooms = mockDb.classrooms
      .filter((c) => c.school === auth.schoolId && c.academic_year === academicYearId)
      .map((c) => ({
        classroom: c,
        levelOrder: mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
      }))
      .sort((a, b) =>
        a.levelOrder !== b.levelOrder
          ? a.levelOrder - b.levelOrder
          : a.classroom.name.localeCompare(b.classroom.name, 'fr'),
      )

    let totalExpected = 0
    let totalCollected = 0
    let totalRemaining = 0

    const classrooms: ClassroomRecoveryDto[] = yearClassrooms.map(({ classroom }) => {
      const enrollments = mockDb.enrollments.filter(
        (e) =>
          e.school === auth.schoolId &&
          e.classroom === classroom.id &&
          e.academic_year === academicYearId,
      )
      const feeConfig = mockDb.feeConfigs.find(
        (fc) =>
          fc.school === auth.schoolId &&
          fc.classroom === classroom.id &&
          fc.academic_year === academicYearId,
      )
      let clsExpected = 0
      let clsCollected = 0
      let clsRemaining = 0
      let overdueCount = 0

      for (const enr of enrollments) {
        const detail = computeStudentTuition(auth.schoolId, enr.student, academicYearId)
        if (detail && detail.has_fee_config) {
          clsExpected += detail.total_due
          clsCollected += detail.total_paid
          clsRemaining += detail.total_remaining
          if (detail.overall_status === 'OVERDUE') {
            overdueCount += 1
          }
        }
      }

      totalExpected += clsExpected
      totalCollected += clsCollected
      totalRemaining += clsRemaining

      return {
        classroom: classroom.id,
        classroom_name: classroom.name,
        level_name: classroom.level_name,
        students_count: enrollments.length,
        configured: Boolean(feeConfig),
        total_expected: clsExpected,
        total_collected: clsCollected,
        total_remaining: clsRemaining,
        recovery_rate:
          clsExpected > 0 ? Math.round((clsCollected / clsExpected) * 1000) / 10 : 0,
        overdue_students_count: overdueCount,
      }
    })

    const availableYears = mockDb.years
      .filter((y) => y.school === auth.schoolId)
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((y) => ({
        id: y.id,
        label: y.label,
        is_active: y.is_active,
        is_archived: y.is_archived,
      }))

    return HttpResponse.json({
      academic_year: academicYearId,
      academic_year_label: year.label,
      available_years: availableYears,
      reference_date: getLocalDateInTimezone(school.timezone),
      total_expected: totalExpected,
      total_collected: totalCollected,
      total_remaining: totalRemaining,
      overall_recovery_rate:
        totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0,
      classrooms,
    })
  }),

  http.get('/api/reports/unpaid/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'financial_reports', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const yearParam = url.searchParams.get('academic_year')
    const academicYearId = resolveSchoolYearId(auth.schoolId, yearParam)
    if (!academicYearId) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }

    const { items, installmentLabels } = buildUnpaidItems(auth.schoolId, academicYearId, {
      classroomId: url.searchParams.get('classroom'),
      installmentLabel: url.searchParams.get('installment_label'),
      overdueOnly: url.searchParams.get('overdue_only') === 'true',
      search: url.searchParams.get('search') ?? '',
    })

    const totalRemaining = items.reduce((sum, i) => sum + i.total_remaining, 0)
    const totalOverdue = items.reduce((sum, i) => sum + i.overdue_amount, 0)

    return HttpResponse.json({
      ...paginate(items, url),
      academic_year: academicYearId,
      available_installment_labels: installmentLabels,
      summary: {
        students_count: items.length,
        total_remaining: totalRemaining,
        total_overdue: totalOverdue,
      },
    })
  }),

  http.get('/api/reports/unpaid/export.csv', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'financial_reports', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const yearParam = url.searchParams.get('academic_year')
    const academicYearId = resolveSchoolYearId(auth.schoolId, yearParam)
    if (!academicYearId) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    const year = mockDb.years.find((y) => y.id === academicYearId)!

    const { items } = buildUnpaidItems(auth.schoolId, academicYearId, {
      classroomId: url.searchParams.get('classroom'),
      installmentLabel: url.searchParams.get('installment_label'),
      overdueOnly: url.searchParams.get('overdue_only') === 'true',
      search: url.searchParams.get('search') ?? '',
    })

    const escapeCsv = (val: string | number | null) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`

    const header = [
      'Matricule',
      'Élève',
      'Classe',
      'Téléphone tuteur',
      'Total dû (FCFA)',
      'Total payé (FCFA)',
      'Reste à payer (FCFA)',
      'Montant en retard (FCFA)',
      'Statut',
    ].join(';')

    const lines = items.map((item) =>
      [
        escapeCsv(item.matricule),
        escapeCsv(item.student_name),
        escapeCsv(item.classroom_name),
        escapeCsv(item.guardian_phone ?? ''),
        item.total_due,
        item.total_paid,
        item.total_remaining,
        item.overdue_amount,
        escapeCsv(item.overall_status),
      ].join(';'),
    )

    const csv = `\uFEFF${[header, ...lines].join('\n')}`
    return new HttpResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="impayes-${year.label}.csv"`,
      },
    })
  }),
]
