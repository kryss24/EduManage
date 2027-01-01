import { apiFetch } from '../client'
import type {
  DeductionInput,
  HourDecisionInput,
  MonthHoursDto,
  MonthStatementsDto,
  OwnMonthDto,
  PayslipDto,
  StatementDto,
  TeacherMonthDto,
} from '../types/payroll'

/** Mois écrits « AAAA-MM ». */
export const listMonthHours = (month: string) =>
  apiFetch<MonthHoursDto>(`/payroll/hours/?month=${month}`)

export const getTeacherHours = (teacher: string, month: string) =>
  apiFetch<TeacherMonthDto>(`/payroll/teachers/${teacher}/hours/?month=${month}`)

export const decideHours = (input: HourDecisionInput) =>
  apiFetch<void>('/payroll/hours/decide/', { method: 'POST', body: input })

/** Cours déjà payé : l'erreur se règle avec le prochain salaire. */
export const correctHour = ({ hour, reason }: { hour: string; reason: string }) =>
  apiFetch<void>(`/payroll/corrections/${hour}/`, { method: 'POST', body: { reason } })

export const cancelCorrection = (hour: string) =>
  apiFetch<void>(`/payroll/corrections/${hour}/`, { method: 'DELETE' })

export const listPermanents = (month: string) =>
  apiFetch<MonthStatementsDto>(`/payroll/permanents/?month=${month}`)

/** Un montant de 0 : ne rien retenir. */
export const decideDeduction = ({ teacher, ...input }: DeductionInput & { teacher: string }) =>
  apiFetch<StatementDto>(`/payroll/teachers/${teacher}/deduction/`, { method: 'PUT', body: input })

export const getPayslip = (teacher: string, month: string) =>
  apiFetch<PayslipDto>(`/payroll/payslip/?teacher=${teacher}&month=${month}`)

export const getOwnHours = (month: string) =>
  apiFetch<OwnMonthDto>(`/teachers/me/hours/?month=${month}`)
