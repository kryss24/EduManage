import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { RollCallSlotDto } from '../../api/types/attendance'
import { Alert } from '../../components/ui'
import { CorrectionPanel } from './CorrectionPanel'
import { DayField } from './DayField'
import { clock, doubtText, plural, rollCallPath } from './format'
import { useRollCallsQuery } from './hooks'

export function RollCallsTab({ date, onDate }: { date: string; onDate: (date: string) => void }) {
  const query = useRollCallsQuery(date)
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const slots = query.data?.results ?? []
  const done = slots.filter((slot) => slot.id)
  const started = slots.filter((slot) => slot.id || slot.started)
  const chosen = slots.find((slot) => slot.id === selected && selected)
  return (
    <div className="space-y-4">
      <DayField date={date} onChange={onDate} />
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !query.data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des appels...
        </p>
      ) : slots.length === 0 ? (
        <p className="border-y border-[var(--color-ruling)] py-8 text-center text-sm text-[var(--color-text-muted)]">
          Aucun cours ce jour-là.
        </p>
      ) : (
        <>
          <p className="text-sm font-medium">
            {started.length === 0
              ? 'Aucun cours n’a encore commencé.'
              : `${plural(done.length, 'appel')} ${done.length > 1 ? 'terminés' : 'terminé'} sur ${started.length}.`}
          </p>
          <div className={chosen ? 'grid items-start gap-5 xl:grid-cols-[7fr_5fr]' : ''}>
            <SlotTable
              slots={slots}
              selected={chosen?.id}
              onSelect={(id) => {
                setMessage('')
                setSelected(id)
              }}
            />
            {chosen && (
              <CorrectionPanel
                key={chosen.id}
                slot={chosen}
                onSaved={() => setMessage('Correction enregistrée.')}
                onClose={() => setSelected(null)}
              />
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
  slots: RollCallSlotDto[]
  selected?: string | null
  onSelect: (id: string) => void
}

function SlotTable({ slots, selected, onSelect }: TableProps) {
  return (
    <div className="relative overflow-x-auto rounded-xl border border-[var(--color-border)]">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Appels du jour</caption>
        <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)]">
          <tr>
            {['Heure', 'Classe', 'Cours', 'Enseignant', 'Appel'].map((title) => (
              <th
                key={title}
                scope="col"
                className={`px-4 py-2.5 font-medium ${title === 'Enseignant' ? 'max-sm:hidden' : ''}`}
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {slots.map((slot) => (
            <tr
              key={`${slot.classroom.id}-${slot.start_time}`}
              className={`border-l-4 ${
                slot.id && slot.id === selected
                  ? 'border-l-[var(--color-primary)] bg-[var(--color-primary-light)]/60'
                  : 'border-l-transparent'
              }`}
            >
              <td className="px-4 py-3 whitespace-nowrap tabular-nums">{slot.start_time}</td>
              <td className="px-4 py-3 whitespace-nowrap">{slot.classroom.name}</td>
              <td className="px-4 py-3">{slot.label}</td>
              <td className="px-4 py-3 max-sm:hidden">{slot.teachers.join(', ')}</td>
              <td className="px-4 py-3">
                <SlotState slot={slot} isSelected={slot.id === selected} onSelect={onSelect} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SlotState({
  slot,
  isSelected,
  onSelect,
}: {
  slot: RollCallSlotDto
  isSelected: boolean
  onSelect: (id: string) => void
}) {
  const which = `${slot.classroom.name}, ${slot.label}`
  if (slot.id) {
    return (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="whitespace-nowrap text-[var(--color-primary)]">
          Terminé à {clock(slot.done_at!)}
        </span>
        {slot.without_card > 0 && (
          <span className="whitespace-nowrap text-[var(--color-text-muted)]">
            {slot.without_card} sans carte
          </span>
        )}
        {slot.doubt && <span className="font-medium text-[#a63b00]">{doubtText(slot.doubt)}</span>}
        <button
          type="button"
          aria-pressed={isSelected}
          aria-label={`Corriger l’appel, ${which}`}
          onClick={() => onSelect(slot.id!)}
          className="text-action text-sm text-[var(--color-primary)]"
        >
          Corriger
        </button>
      </span>
    )
  }
  if (!slot.started) {
    return <span className="text-[var(--color-text-muted)]">Pas encore commencé</span>
  }
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-medium whitespace-nowrap text-[#a63b00]">Pas fait</span>
      <Link
        to={rollCallPath({ ...slot, classroom: slot.classroom.id })}
        aria-label={`Faire l’appel, ${which}`}
        className="text-action text-sm text-[var(--color-primary)]"
      >
        Faire l’appel
      </Link>
    </span>
  )
}
