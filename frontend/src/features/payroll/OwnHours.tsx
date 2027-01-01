import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { OwnHourDto, TeacherHoursDto } from '../../api/types/payroll'
import { Alert } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { hoursShort, hoursWith } from '../../utils/hours'
import { currentMonth, STATUS_LABELS } from './format'
import { useOwnHoursQuery } from './hooks'
import { MonthSelect } from './MonthSelect'

/** Les cours du mois et ce que l'école en a décidé. */
export function OwnHours() {
  const [month, setMonth] = useState(currentMonth)
  const { data, error } = useOwnHoursQuery(month)
  return (
    <div className="space-y-4">
      <MonthSelect month={month} onChange={setMonth} />
      {error ? (
        <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
      ) : !data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des heures...
        </p>
      ) : !data.summary ? (
        <p className="py-8 text-center text-sm text-[var(--color-text-muted)]">
          Les heures n’étaient pas relevées ce mois-là.
        </p>
      ) : (
        <div className="max-w-2xl rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
          <div className="ruled-margin ml-16 py-5 pr-4 pl-4">
            <Summary summary={data.summary} />
          </div>
          {data.hours.length === 0 && (
            <p className="ruled-margin ml-16 pb-6 pl-4 text-sm text-[var(--color-text-muted)]">
              Aucun cours terminé ce mois-ci.
            </p>
          )}
          <ul>
            {data.hours.map((hour) => (
              <Line key={hour.id} hour={hour} />
            ))}
          </ul>
          <p className="ruled-margin ml-16 pt-4 pr-4 pb-6 pl-4 text-sm text-[var(--color-text-muted)]">
            Une question sur une heure ? Parlez-en à la direction avant la fin du mois.
          </p>
        </div>
      )}
    </div>
  )
}

function Summary({ summary }: { summary: TeacherHoursDto }) {
  const { validated_minutes, validated_amount, hourly_rate, pending_minutes } = summary
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
      <p className="text-lg font-semibold text-[var(--color-primary)]">
        {hoursWith(validated_minutes, 'validée')}
      </p>
      <p className="text-sm">
        {formatMoney(validated_amount)}
        {hourly_rate !== null && ` à ${formatMoney(hourly_rate)} par heure`}
      </p>
      {pending_minutes > 0 && (
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
          {hoursShort(pending_minutes)} attendent la validation de l’école
        </p>
      )}
    </div>
  )
}

const TONES = {
  PENDING: 'text-[var(--color-primary)]',
  VALIDATED: '',
  REJECTED: 'text-[var(--color-text-muted)]',
  NOT_COUNTED: 'text-[var(--color-text-muted)]',
}

function Line({ hour }: { hour: OwnHourDto }) {
  const day = new Date(`${hour.date}T12:00:00`)
  const { correction } = hour
  const note =
    hour.status === 'REJECTED'
      ? `Motif : ${hour.reason}`
      : hour.cause && hour.status === 'NOT_COUNTED'
        ? hour.cause_label
        : ''
  return (
    <li className="grid grid-cols-[4rem_1fr] border-t border-[var(--color-ruling)] text-sm">
      <p className="py-3 pr-2 text-right font-medium text-[var(--color-text-muted)]">
        {day.getDate()} {day.toLocaleDateString('fr-FR', { month: 'short' })}
      </p>
      <div className="ruled-margin min-w-0 py-3 pr-4 pl-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-semibold">
            {hour.subject_name}, {hour.classroom_name}
          </p>
          <p className={`font-medium whitespace-nowrap ${TONES[hour.status]}`}>
            {hour.is_paid && hour.status === 'VALIDATED' ? 'Payée' : STATUS_LABELS[hour.status]}
          </p>
        </div>
        <p className="text-[var(--color-text-muted)] tabular-nums">
          {hour.start_time} - {hour.end_time}, {hoursShort(hour.minutes)}
        </p>
        {note && <p className="text-[var(--color-text-muted)]">{note}</p>}
        {correction && (
          <p className="text-[var(--color-text-muted)]">
            {correction.minutes < 0 ? 'Payée en trop' : 'Oubliée'} :{' '}
            {correction.is_paid ? 'réglé avec un autre salaire' : 'réglé avec le prochain salaire'}.
            Motif : {correction.reason}
          </p>
        )}
      </div>
    </li>
  )
}
