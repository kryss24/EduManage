import { http, HttpResponse } from 'msw'
import type { BalanceReportDto } from '../../api/types/reports'
import { monthsBetween } from '../../utils/months'
import { getLocalDateInTimezone } from '../../utils/paymentStatus'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'

const sum = (rows: { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0)

export const balanceHandlers = [
  http.get('/api/reports/balance/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'financial_reports', 'L')
    if ('error' in auth) return auth.error

    const { timezone } = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const params = new URL(request.url).searchParams
    const dateTo = params.get('date_to') ?? getLocalDateInTimezone(timezone)
    const dateFrom = params.get('date_from') ?? `${dateTo.slice(0, 7)}-01`
    if (dateFrom > dateTo) {
      return HttpResponse.json(
        { date_to: ['La fin de la période précède son début.'] },
        { status: 400 },
      )
    }
    if ((Date.parse(dateTo) - Date.parse(dateFrom)) / 86_400_000 > 3 * 366) {
      return HttpResponse.json(
        { date_from: ['La période ne peut pas dépasser trois ans.'] },
        { status: 400 },
      )
    }

    const inPeriod = (rows: { school: string; status: string; paid_at: string; amount: number }[]) =>
      rows
        .filter((row) => row.school === auth.schoolId && row.status === 'VALID')
        .map(({ amount, paid_at }) => ({
          amount,
          day: getLocalDateInTimezone(timezone, new Date(paid_at)),
        }))
        .filter(({ day }) => day >= dateFrom && day <= dateTo)
    const income = inPeriod(mockDb.payments)
    const salaries = inPeriod(mockDb.salaryPayments)

    const report: BalanceReportDto = {
      date_from: dateFrom,
      date_to: dateTo,
      monthly_payroll: mockDb.teachers
        .filter((t) => t.school === auth.schoolId && t.is_active)
        .reduce((total, t) => total + (t.monthly_salary ?? 0), 0),
      total_collected: sum(income),
      total_salaries: sum(salaries),
      balance: sum(income) - sum(salaries),
      payments_count: income.length,
      salaries_count: salaries.length,
      months: monthsBetween(dateFrom.slice(0, 7), dateTo.slice(0, 7)).map((month) => {
        const collected = sum(income.filter(({ day }) => day.startsWith(month)))
        const paid = sum(salaries.filter(({ day }) => day.startsWith(month)))
        return { month, collected, salaries: paid, balance: collected - paid }
      }),
    }
    return HttpResponse.json(report)
  }),
]
