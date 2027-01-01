import { useId, useState } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { decideDeduction } from '../../api/resources/payroll'
import type { StatementDto } from '../../api/types/payroll'
import { Alert, Button } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { hoursShort } from '../../utils/hours'
import { dayText } from './format'
import { usePayrollMutation } from './hooks'
import { ReasonField } from './ReasonField'

interface Props {
  month: string
  statement: StatementDto
  /** Direction, dans une école qui propose des retenues */
  canDecide: boolean
  onDone: (message: string) => void
}

export function StatementPanel({ month, statement, canDecide, onDone }: Props) {
  const id = useId()
  const { name, monthly_salary, planned_minutes, missed_minutes, deduction, is_paid } = statement
  const events = eventsOf(statement)
  const isOpen = canDecide && !is_paid && monthly_salary !== null
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 xl:sticky xl:top-4"
    >
      <div>
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {name}
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          {monthly_salary === null
            ? 'Salaire mensuel non défini'
            : `Salaire mensuel : ${formatMoney(monthly_salary)}`}
          , {hoursShort(planned_minutes)} prévues
        </p>
      </div>
      {events.length === 0 ? (
        <p className="text-sm">Ni cours non fait, ni retard ce mois-ci.</p>
      ) : (
        <ul className="max-h-72 list-disc space-y-1.5 overflow-y-auto pl-5 text-sm marker:text-[var(--color-primary)]">
          {events.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      {deduction !== null && (
        <p className="text-sm">
          {deduction
            ? `Retenue décidée : ${formatMoney(deduction)}. Motif : ${statement.deduction_reason}`
            : 'Décision : ne rien retenir.'}
        </p>
      )}
      {is_paid && <p className="text-sm">Le salaire de ce mois est payé.</p>}
      {isOpen && (missed_minutes > 0 || deduction !== null) ? (
        <DeductionForm month={month} statement={statement} onDone={onDone} />
      ) : (
        <Button variant="ghost" size="sm" onClick={() => onDone('')}>
          Fermer
        </Button>
      )}
    </section>
  )
}

/** Par jour : « Mardi 12 janvier, 10:00 : cours non fait, 1 h », puis les retards. */
function eventsOf({ missed, late }: StatementDto): string[] {
  const days = [...new Set([...missed, ...late].map(({ date }) => date))].sort()
  return days.flatMap((day) => {
    const lost = missed.filter(({ date }) => date === day)
    const total = hoursShort(lost.reduce((sum, { minutes }) => sum + minutes, 0))
    return [
      ...(lost.length > 1
        ? [`${dayText(day)} : ${lost.length} cours non faits, ${total}`]
        : lost.map((row) => `${dayText(day)}, ${row.start_time} : cours non fait, ${total}`)),
      ...late
        .filter(({ date }) => date === day)
        .map((row) => `${dayText(day)}, ${row.start_time} : retard de ${row.late_minutes} min`),
    ]
  })
}

function DeductionForm({ month, statement, onDone }: Omit<Props, 'canDecide'>) {
  const id = useId()
  const decide = usePayrollMutation(decideDeduction)
  const { teacher, proposed, monthly_salary, planned_minutes, missed_minutes } = statement
  const [amount, setAmount] = useState(String(statement.deduction || proposed || ''))
  const [reason, setReason] = useState(statement.deduction_reason)
  const errors = extractFieldErrors(decide.error)
  const value = /^\d+$/.test(amount.replace(/\s/g, '')) ? Number(amount.replace(/\s/g, '')) : 0
  const send = (kept: number) =>
    decide.mutate(
      { teacher, month, amount: kept, reason: kept ? reason.trim() : '' },
      { onSuccess: () => onDone(kept ? 'Retenue notée.' : 'Rien ne sera retenu.') },
    )
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        send(value)
      }}
    >
      {decide.isError && !errors.amount && !errors.reason && (
        <Alert variant="danger">{getHumanErrorMessage(decide.error)}</Alert>
      )}
      {proposed > 0 && (
        <p className="text-sm">
          <span className="font-medium text-[var(--color-primary)]">
            Retenue proposée : {formatMoney(proposed)}
          </span>
          <span className="block text-[var(--color-text-muted)]">
            {formatMoney(monthly_salary!)} ÷ {hoursShort(planned_minutes)} ×{' '}
            {hoursShort(missed_minutes)}
          </span>
        </p>
      )}
      <div>
        <label htmlFor={`${id}-amount`} className="mb-1 block text-sm font-medium">
          Montant de la retenue
        </label>
        <div className="flex items-center gap-2 text-sm">
          <input
            id={`${id}-amount`}
            inputMode="numeric"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? `${id}-amount-error` : undefined}
            className="min-h-11 w-36 rounded-lg border border-[var(--color-border)] bg-white px-3"
          />
          FCFA
        </div>
        {errors.amount && (
          <p
            id={`${id}-amount-error`}
            role="alert"
            className="mt-1 text-sm text-[var(--color-danger)]"
          >
            {errors.amount}
          </p>
        )}
      </div>
      <ReasonField
        label="Motif, lu par l’enseignant"
        value={reason}
        error={errors.reason}
        onChange={setReason}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isLoading={decide.isPending} disabled={!value || !reason.trim()}>
          Appliquer la retenue
        </Button>
        <Button variant="secondary" disabled={decide.isPending} onClick={() => send(0)}>
          Ne rien retenir
        </Button>
      </div>
    </form>
  )
}
