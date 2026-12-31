import { useState } from 'react'
import { ApiError } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import { FINDINGS_PER_PAGE } from '../../api/resources/checks'
import type { FindingDto, FindingSubject } from '../../api/types/checks'
import { Alert, EmptyState, PaginationBar } from '../../components/ui'
import { DAY_NAMES, dayAndMonth, weekday } from '../../utils/week'
import { FILTER } from '../attendance/format'
import { FindingPanel } from './FindingPanel'
import { useFindingsQuery } from './hooks'

const SUBJECTS: [FindingSubject | '', string][] = [
  ['', 'Tout'],
  ['ROLL_CALL', 'Appel'],
  ['CHECK_IN', 'Pointage'],
  ['ABSENCE', 'Absence'],
]

/** Situations trouvées par les contrôles automatiques, à traiter par la direction. */
export function ChecksTab() {
  const [subject, setSubject] = useState<FindingSubject | ''>('')
  const [closed, setClosed] = useState(false)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const query = useFindingsQuery({ closed, subject: subject || undefined, page })
  const { data, error } = query
  const rows = data?.results ?? []
  const chosen = rows.find((row) => row.id === selected)

  const show = (change: () => void) => {
    change()
    setPage(1)
    setSelected(null)
    setMessage('')
  }
  if (error instanceof ApiError && error.code === 'plan_feature_unavailable') {
    return (
      <EmptyState
        title="Contrôles automatiques non compris dans votre offre"
        description="Avec l’offre Premium, l’application cherche les appels oubliés, les cours sans pointage et les absences répétées, puis les met ici."
      />
    )
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Montrer"
          value={subject}
          onChange={(event) =>
            show(() => setSubject(event.target.value as FindingSubject | ''))
          }
          className={FILTER}
        >
          {SUBJECTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <div
          role="group"
          aria-label="Constats montrés"
          className="flex rounded-lg border border-[var(--color-border)] bg-white p-0.5"
        >
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={value === closed}
              onClick={() => show(() => setClosed(value))}
              className={`min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
                value === closed
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'hover:bg-[var(--color-bg)]'
              }`}
            >
              {value ? 'Traités' : `À traiter${data ? ` (${data.open_count})` : ''}`}
            </button>
          ))}
        </div>
      </div>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
      ) : !data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des constats...
        </p>
      ) : (
        <div className={chosen ? 'grid items-start gap-5 xl:grid-cols-[7fr_5fr]' : ''}>
          <div>
            <FindingTable
              rows={rows}
              isEmptyBecauseDone={!closed && !subject}
              selected={chosen?.id}
              onSelect={(id) => {
                setMessage('')
                setSelected(id)
              }}
            />
            {data.count > FINDINGS_PER_PAGE && (
              <PaginationBar
                page={page}
                pageSize={FINDINGS_PER_PAGE}
                totalCount={data.count}
                hasNext={Boolean(data.next)}
                hasPrevious={Boolean(data.previous)}
                onPageChange={(next) => {
                  setSelected(null)
                  setPage(next)
                }}
              />
            )}
          </div>
          {chosen && (
            <FindingPanel
              key={chosen.id}
              finding={chosen}
              onClose={(saved) => {
                setSelected(null)
                // La dernière ligne d'une page vient peut-être d'en sortir
                if (saved && rows.length === 1 && page > 1) setPage(page - 1)
                if (saved) setMessage(saved)
              }}
            />
          )}
        </div>
      )}
      <p aria-live="polite" className="text-sm font-medium text-[var(--color-success)]">
        {message}
      </p>
    </div>
  )
}

const moment = ({ day, time }: FindingDto) =>
  `${DAY_NAMES[weekday(day) - 1]} ${dayAndMonth(day)}${time ? `, ${time}` : ''}`

interface TableProps {
  rows: FindingDto[]
  isEmptyBecauseDone: boolean
  selected?: string
  onSelect: (id: string) => void
}

function FindingTable({ rows, isEmptyBecauseDone, selected, onSelect }: TableProps) {
  if (rows.length === 0) {
    return (
      <p className="border-y border-[var(--color-ruling)] py-8 text-center text-sm text-[var(--color-text-muted)]">
        {isEmptyBecauseDone ? 'Rien à vérifier pour le moment.' : 'Rien à montrer pour ce choix.'}
      </p>
    )
  }
  return (
    <div className="relative overflow-x-auto rounded-xl border border-[var(--color-border)]">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Situations à vérifier</caption>
        <thead className="bg-[var(--color-primary-light)]/60 text-[var(--color-text-muted)]">
          <tr>
            {['Jour', 'Constat', 'Qui', 'Classe'].map((title) => (
              <th key={title} scope="col" className="px-4 py-2.5 font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {rows.map((row) => {
            const isSelected = row.id === selected
            return (
              <tr
                key={row.id}
                className={`border-l-4 ${
                  isSelected
                    ? 'border-l-[var(--color-primary)] bg-[var(--color-primary-light)]/60 font-medium'
                    : 'border-l-transparent'
                }`}
              >
                <td className="px-4 py-3 tabular-nums sm:whitespace-nowrap">{moment(row)}</td>
                <td className="min-w-44 px-4 py-3">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={[row.label, row.who || row.classroom_name, moment(row)].join(', ')}
                    onClick={() => onSelect(row.id)}
                    className="text-action text-left text-sm text-[var(--color-primary)]"
                  >
                    {row.label}
                  </button>
                </td>
                <td className="px-4 py-3">{row.who || '-'}</td>
                <td className="px-4 py-3 whitespace-nowrap">{row.classroom_name ?? '-'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
