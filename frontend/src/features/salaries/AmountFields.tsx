import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { PayslipDto } from '../../api/types/payroll'
import type { TeacherSalarySummaryDto } from '../../api/types/salaries'
import { Alert, Input } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { hoursShort } from '../../utils/hours'
import { monthName } from '../../utils/months'
import { hoursPath, lineText, signedMoney } from '../payroll/format'
import type { SalaryPayment } from './useSalaryPayment'

interface Props {
  payment: SalaryPayment
  target: TeacherSalarySummaryDto
}

/** Mois et montant : calculés pour un vacataire, saisis pour un salaire fixe. */
export function AmountFields({ payment, target }: Props) {
  const { payslip, payMonth } = payment
  const slip = payslip.data
  const path = hoursPath(target.teacher, payMonth)
  if (slip?.is_hourly) {
    return (
      <>
        <p className="text-sm text-[var(--color-text-muted)]">{monthName(payMonth, true)}</p>
        <Calculation slip={slip}>
          <Link to={path} className="text-action text-sm text-[var(--color-primary)]">
            Voir les heures
          </Link>
        </Calculation>
        {slip.pending_minutes > 0 ? (
          <Alert variant="warning">
            {hoursShort(slip.pending_minutes)} attendent encore la validation de la direction. Le
            salaire se paie ensuite.
          </Alert>
        ) : (
          <p className="text-sm text-[var(--color-text-muted)]">
            {slip.total
              ? 'Le montant vient des heures validées par la direction. Un seul versement par mois.'
              : 'Aucune heure validée pour ce mois : il n’y a rien à payer.'}
          </p>
        )}
      </>
    )
  }
  if (payslip.isLoading && target.contract_type === 'HOURLY') {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Calcul du montant...
      </p>
    )
  }
  return (
    <>
      {payslip.isError && <Alert variant="danger">{getHumanErrorMessage(payslip.error)}</Alert>}
      <Input
        label="Mois concerné"
        type="month"
        value={payMonth}
        onChange={(e) => {
          payment.setPayMonth(e.target.value)
          payment.forgetKey()
        }}
        error={payment.payFieldErrors.month}
        required
      />
      {slip && slip.lines.length > 0 && <Calculation slip={slip} />}
      <Input
        label="Montant du versement (FCFA)"
        type="text"
        inputMode="numeric"
        value={payment.payAmountRaw}
        onChange={(e) => {
          payment.setPayAmountRaw(e.target.value)
          payment.forgetKey()
        }}
        error={payment.payFieldErrors.amount}
        helperText={
          target.monthly_salary !== null
            ? `Salaire de base : ${formatMoney(target.monthly_salary)}`
            : 'Entier positif en FCFA'
        }
      />
    </>
  )
}

function Calculation({ slip, children }: { slip: PayslipDto; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-primary-light)]/50 p-4 text-sm">
      <dl className="space-y-2 tabular-nums">
        {slip.lines.map((line) => (
          <div key={line.label} className="flex justify-between gap-4">
            <dt>{lineText(line)}</dt>
            <dd className="whitespace-nowrap">{signedMoney(line.amount)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-[var(--color-border)] pt-2 text-base font-semibold first:border-t-0 first:pt-0">
          <dt>À payer</dt>
          <dd className="whitespace-nowrap">{signedMoney(slip.total ?? 0)}</dd>
        </div>
      </dl>
      {children && <p className="mt-3">{children}</p>}
    </div>
  )
}
