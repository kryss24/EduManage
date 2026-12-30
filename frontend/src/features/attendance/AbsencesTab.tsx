import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { AbsenceDto } from '../../api/types/attendance'
import { Alert } from '../../components/ui'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { DayField } from './DayField'
import { FILTER, markText, plural } from './format'
import { useAbsencesQuery } from './hooks'
import { JustifyPanel } from './JustifyPanel'
import { StatePill } from './StatePill'

type Shown = 'all' | 'open' | 'done'

const SHOWN: [Shown, string][] = [
  ['all', 'Tous'],
  ['open', 'À justifier'],
  ['done', 'Justifiées'],
]

const isDone = ({ state }: AbsenceDto) => state === 'ACCEPTED'

interface Props {
  date: string
  onDate: (date: string) => void
  onReasons: () => void
}

export function AbsencesTab({ date, onDate, onReasons }: Props) {
  const { activeYear } = useAcademicContext()
  const classrooms = useClassroomsQuery({
    academic_year: activeYear?.id,
    page_size: 100,
    ordering: 'level__order',
  }).data?.results
  const [classroom, setClassroom] = useState('')
  const [shown, setShown] = useState<Shown>('all')
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const query = useAbsencesQuery({ date, classroom })
  const rows = query.data ?? []
  const open = rows.filter((row) => !isDone(row))
  const visible = shown === 'all' ? rows : shown === 'open' ? open : rows.filter(isDone)
  const chosen = rows.find((row) => row.id === selected)
  const absent = rows.filter((row) => row.status === 'ABSENT').length

  const select = (row: AbsenceDto) => {
    setMessage('')
    if (row.state === 'PENDING') onReasons()
    else setSelected(row.id)
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <DayField date={date} onChange={onDate} />
        <label className="flex items-center gap-2 text-sm font-medium">
          Classe
          <select
            value={classroom}
            onChange={(event) => setClassroom(event.target.value)}
            className={FILTER}
          >
            <option value="">Toutes les classes</option>
            {classrooms?.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div
          role="group"
          aria-label="Absences montrées"
          className="flex rounded-lg border border-[var(--color-border)] bg-white p-0.5 md:ml-auto"
        >
          {SHOWN.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === shown}
              onClick={() => setShown(value)}
              className={`min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
                value === shown
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'hover:bg-[var(--color-bg)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !query.data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des absences...
        </p>
      ) : (
        <>
          <p className="text-sm font-medium">
            {plural(absent, 'absence')}, {plural(rows.length - absent, 'retard')}, {open.length} à
            justifier.
          </p>
          <div className={chosen ? 'grid items-start gap-5 xl:grid-cols-[2fr_1fr]' : ''}>
            <AbsenceTable rows={visible} selected={chosen?.id} onSelect={select} />
            {chosen && (
              <JustifyPanel
                key={chosen.id}
                absence={chosen}
                onClose={(saved) => {
                  setSelected(null)
                  if (saved) setMessage('Motif enregistré.')
                }}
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

function stateText({ state, reason }: AbsenceDto): string {
  switch (state) {
    case 'ACCEPTED':
      return `Justifiée : ${reason}`
    case 'PENDING':
      return 'Motif du parent à lire'
    case 'REFUSED':
      return 'Motif refusé, à justifier'
    default:
      return 'À justifier'
  }
}

interface TableProps {
  rows: AbsenceDto[]
  selected?: string
  onSelect: (row: AbsenceDto) => void
}

function AbsenceTable({ rows, selected, onSelect }: TableProps) {
  if (rows.length === 0) {
    return (
      <p className="border-y border-[var(--color-ruling)] py-8 text-center text-sm text-[var(--color-text-muted)]">
        Rien à montrer pour ce choix.
      </p>
    )
  }
  return (
    <div className="relative overflow-x-auto rounded-xl border border-[var(--color-border)]">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Absences et retards du jour</caption>
        <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)]">
          <tr>
            {['Élève', 'Classe', 'Cours', 'Relevé', 'État'].map((title) => (
              <th key={title} scope="col" className="px-4 py-2.5 font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {rows.map((row) => {
            const name = `${row.student.last_name} ${row.student.first_name}`
            return (
              <tr
                key={row.id}
                className={`border-l-4 ${
                  row.id === selected ? 'border-l-[#a63b00] bg-[#ffdbcb]/40' : 'border-l-transparent'
                }`}
              >
                <td className="min-w-36 px-4 py-3">
                  {isDone(row) ? (
                    <span className="font-medium">{name}</span>
                  ) : (
                    <button
                      type="button"
                      aria-pressed={row.id === selected}
                      onClick={() => onSelect(row)}
                      className="text-action text-left text-sm text-[var(--color-primary)]"
                    >
                      {name}
                    </button>
                  )}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{row.classroom.name}</td>
                <td className="px-4 py-3">
                  {row.label}
                  <span className="block text-xs whitespace-nowrap text-[var(--color-text-muted)]">
                    {row.start_time} - {row.end_time}
                  </span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {markText(row.status, row.late_minutes)}
                </td>
                <td className="min-w-44 px-4 py-3">
                  <StatePill state={row.state}>{stateText(row)}</StatePill>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
