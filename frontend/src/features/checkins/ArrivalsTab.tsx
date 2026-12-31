import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ArrivalCorrectionDto, ShiftDto } from '../../api/types/checkIns'
import { Alert } from '../../components/ui'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { DayField } from '../attendance/DayField'
import { clock, doubtText } from '../attendance/format'
import { ArrivalPanel } from './ArrivalPanel'
import { daySummary, shiftText } from './format'
import { useArrivalsQuery } from './hooks'

const keyOf = (shift: ShiftDto) => `${shift.teacher.id}-${shift.start_time}`

/** Arrivées des enseignants un jour donné ; la direction note celles qui manquent. */
export function ArrivalsTab({ date, onDate }: { date: string; onDate: (date: string) => void }) {
  const query = useArrivalsQuery(date)
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const { active, results = [], corrections = [] } = query.data ?? {}
  const chosen = results.find((shift) => keyOf(shift) === selected)
  const hasSide = Boolean(chosen) || corrections.length > 0
  return (
    <div className="space-y-4">
      <DayField date={date} onChange={onDate} />
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !query.data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des arrivées...
        </p>
      ) : !active ? (
        <p className="border-y border-[var(--color-ruling)] py-8 text-center text-sm">
          Le pointage n’est pas activé.{' '}
          <Link to="/settings?tab=check-in" className="text-[var(--color-primary)] underline">
            L’activer dans les paramètres
          </Link>
        </p>
      ) : (
        <>
          {daySummary(results).map((sentence) => (
            <p key={sentence} className="text-sm font-medium">
              {sentence}
            </p>
          ))}
          <div className={hasSide ? 'grid items-start gap-5 xl:grid-cols-[7fr_5fr]' : ''}>
            {results.length === 0 ? (
              <p className="border-y border-[var(--color-ruling)] py-8 text-center text-sm text-[var(--color-text-muted)]">
                Aucun enseignant attendu ce jour-là.
              </p>
            ) : (
              <ArrivalsTable
                shifts={results}
                selected={selected}
                onSelect={(key) => {
                  setMessage('')
                  setSelected(key)
                }}
              />
            )}
            {hasSide && (
              <div className="space-y-5">
                {chosen && (
                  <ArrivalPanel
                    key={selected}
                    shift={chosen}
                    onSaved={() => {
                      setMessage(`Arrivée de ${chosen.teacher.name} enregistrée.`)
                      setSelected(null)
                    }}
                    onClose={() => setSelected(null)}
                  />
                )}
                {corrections.length > 0 && <Corrections corrections={corrections} />}
              </div>
            )}
          </div>
        </>
      )}
      <p aria-live="polite" className="text-sm font-medium text-[var(--color-success)]">
        {message}
      </p>
    </div>
  )
}

interface TableProps {
  shifts: ShiftDto[]
  selected: string | null
  onSelect: (key: string) => void
}

function ArrivalsTable({ shifts, selected, onSelect }: TableProps) {
  return (
    <div
      className="relative overflow-x-auto rounded-xl border border-[var(--color-border)]"
      tabIndex={0}
      role="group"
      aria-label="Tableau défilant"
    >
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Arrivées des enseignants</caption>
        <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)]">
          <tr>
            {['Enseignant', 'Attendu', 'Salle', 'Arrivée', 'État'].map((title) => (
              <th key={title} scope="col" className="px-4 py-2.5 font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {shifts.map((shift) => {
            const key = keyOf(shift)
            const isSelected = key === selected
            const isWarning = shift.state === 'MISSING' || shift.state === 'ABSENT'
            return (
              <tr
                key={key}
                className={`border-l-4 ${
                  isSelected
                    ? 'border-l-[var(--color-primary)] bg-[var(--color-primary-light)]/60'
                    : 'border-l-transparent'
                }`}
              >
                <td className="px-4 py-3">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Noter ou corriger l’arrivée de ${shift.teacher.name}, ${shift.label}`}
                    onClick={() => onSelect(key)}
                    className="text-action text-left font-medium text-[var(--color-primary)]"
                  >
                    {shift.teacher.name}
                  </button>
                </td>
                <td className="px-4 py-3">
                  {shift.label} <span className="tabular-nums">{shift.start_time}</span>
                </td>
                <td className="px-4 py-3">{shift.expected_room || '—'}</td>
                <td className="px-4 py-3 tabular-nums">{shift.arrived_at ?? '—'}</td>
                <td className={`px-4 py-3 ${isWarning ? 'font-semibold' : ''}`}>
                  {shiftText(shift)}
                  {shift.doubt && (
                    <span className="block text-xs font-medium text-[#a63b00]">
                      {doubtText(shift.doubt)}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const statusText = (status: ArrivalCorrectionDto['old_status'], time: string | null) =>
  status === '' ? 'pas de pointage' : status === 'ABSENT' ? 'absent' : `présent à ${time}`

function Corrections({ corrections }: { corrections: ArrivalCorrectionDto[] }) {
  return (
    <section
      aria-labelledby="past-arrival-corrections"
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5 text-sm"
    >
      <h2 id="past-arrival-corrections" className="text-lg font-semibold">
        Corrections déjà faites
      </h2>
      <ul className="mt-2 divide-y divide-[var(--color-ruling)]">
        {corrections.map((item) => (
          <li key={item.id} className="py-2">
            <p className="text-[var(--color-text-muted)]">
              {dayAndMonth(toIsoDate(new Date(item.created_at)))}, {clock(item.created_at)},{' '}
              {item.corrected_by}
            </p>
            <p>
              {item.teacher}, {dayAndMonth(item.date)} à {item.start_time} :{' '}
              {statusText(item.old_status, item.old_time)} devient{' '}
              {statusText(item.new_status, item.new_time)}. Motif : {item.reason}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
