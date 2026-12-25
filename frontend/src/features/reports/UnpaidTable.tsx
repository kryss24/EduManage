import type { UnpaidStudentReportItemDto } from '../../api/types/reports'
import { formatMoney, formatDateFr } from '../../utils/formatters'
import { StudentTuitionStatusBadge } from '../payments/PaymentStatusBadges'

interface UnpaidTableProps {
  unpaidRows: UnpaidStudentReportItemDto[]
}

export function UnpaidTable({ unpaidRows }: UnpaidTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th scope="col" className="py-2 pr-3">
              Élève
            </th>
            <th scope="col" className="py-2 pr-3">
              Classe
            </th>
            <th scope="col" className="py-2 pr-3">
              Contact tuteur
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Reste total
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Échu en retard
            </th>
            <th scope="col" className="py-2 pr-3">
              Prochaine échéance
            </th>
            <th scope="col" className="py-2">
              Statut
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {unpaidRows.map((row) => (
            <tr key={row.student}>
              <th scope="row" className="py-2 pr-3 font-medium">
                <div>{row.student_name}</div>
                <div className="text-xs font-normal text-[var(--color-text-muted)]">
                  {row.matricule}
                </div>
              </th>
              <td className="py-2 pr-3 text-[var(--color-text-muted)]">{row.classroom_name}</td>
              <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                {row.guardian_phone ?? '—'}
              </td>
              <td className="py-2 pr-3 text-right font-semibold">
                {formatMoney(row.total_remaining)}
              </td>
              <td className="py-2 pr-3 text-right font-semibold text-[var(--color-danger)]">
                {row.overdue_amount > 0 ? formatMoney(row.overdue_amount) : '0 FCFA'}
              </td>
              <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                {formatDateFr(row.oldest_due_date)}
              </td>
              <td className="py-2">
                <StudentTuitionStatusBadge status={row.overall_status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
