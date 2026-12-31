import { useState } from 'react'
import type { MarkStatus, PupilMarkDto } from '../../api/types/attendance'
import { Input } from '../../components/ui'
import { MarkButtons, MinutesField, type MarkDraft } from './MarkFields'
import { nameOf } from './rollDraft'

const simple = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

interface Props {
  pupils: PupilMarkDto[]
  marks: Record<string, MarkDraft>
  lateAfter: number
  onChoose: (student: string, status: MarkStatus) => void
  onMinutes: (student: string, minutes: string) => void
}

/** Appel à la main : tout le monde est présent, sauf ceux que l'enseignant touche. */
export function ManualList({ pupils, marks, lateAfter, onChoose, onMinutes }: Props) {
  const [search, setSearch] = useState('')
  return (
    <>
      <p className="mt-3 text-sm">Touchez seulement les élèves absents ou en retard.</p>
      <div className="mt-3">
        <Input
          type="search"
          aria-label="Chercher un élève"
          placeholder="Chercher un élève"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <ol className="mt-3 border-y border-[var(--color-ruling)] bg-[var(--color-surface)]">
        {pupils.map((pupil, index) => {
          const name = nameOf(pupil)
          const mark = marks[pupil.id]
          if (!simple(name).includes(simple(search))) return null
          return (
            <li
              key={pupil.id}
              className="grid grid-cols-[2.5rem_1fr] border-b border-[var(--color-ruling)] last:border-b-0"
            >
              <span className="self-center pr-2 text-right text-sm tabular-nums text-[var(--color-text-muted)]">
                {index + 1}
              </span>
              <div className="ruled-margin min-w-0 pr-2 pl-3">
                <div className="flex min-h-16 items-center justify-between gap-2">
                  <span className="min-w-0 font-medium wrap-anywhere">{name}</span>
                  <MarkButtons
                    pupil={name}
                    choices={['ABSENT', 'LATE']}
                    status={mark?.status ?? 'PRESENT'}
                    onChoose={(status) => onChoose(pupil.id, status)}
                  />
                </div>
                {mark?.status === 'LATE' && (
                  <MinutesField
                    pupil={name}
                    value={mark.minutes}
                    lateAfter={lateAfter}
                    onChange={(minutes) => onMinutes(pupil.id, minutes)}
                  />
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}
