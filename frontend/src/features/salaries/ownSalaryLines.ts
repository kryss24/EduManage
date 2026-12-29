import type { OwnSalaryDto } from '../../api/types/salaries'
import { addMonths, monthsBetween } from '../../utils/months'

export interface OwnSalaryLine {
  month: string
  /** Absent : ce mois n'est pas encore payé. */
  payment?: OwnSalaryDto
}

/**
 * Le registre d'une année scolaire : une ligne par versement, annulés compris, et une ligne
 * pour chaque mois sans versement valide. Un salaire de vacances suit l'année qui se termine.
 */
export function ownSalaryLines(
  year: { start_date: string; end_date: string },
  payments: OwnSalaryDto[],
): OwnSalaryLine[] {
  const first = year.start_date.slice(0, 7)
  const last = year.end_date.slice(0, 7)
  const months = monthsBetween(first, addMonths(first, 11))
  return months.flatMap((month) => {
    const paid: OwnSalaryLine[] = payments
      .filter((payment) => payment.month === month)
      .sort((a, b) => a.paid_at.localeCompare(b.paid_at))
      .map((payment) => ({ month, payment }))
    const isSettled = paid.some((line) => line.payment?.status === 'VALID')
    return isSettled || month > last ? paid : [...paid, { month }]
  })
}
