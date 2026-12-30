import { Fragment, useId, useState, type FormEvent, type MouseEvent } from 'react'
import type { HonorRollEntryDto } from '../../api/types/honorRolls'
import { Button, PersonAvatar } from '../../components/ui'
import { formatAverage, pupilName } from './design'

interface HonorRollTableProps {
  entries: HonorRollEntryDto[]
  isSelected: (student: string) => boolean
  previewed: string | undefined
  isBusy: boolean
  onToggle: (student: string) => void
  onToggleAll: () => void
  onPreview: (student: string) => void
  onPrint: (student: string) => void
  onRemove: (student: string, reason: string, onDone: () => void) => void
}

const HEAD = 'px-1.5 sm:px-3 py-2.5 text-xs font-medium text-[var(--color-text-muted)]'
const ACTION = 'text-action cursor-pointer text-sm disabled:cursor-default disabled:opacity-50'

/** Élèves au tableau. Un clic sur la ligne montre son document dans l'aperçu. */
export function HonorRollTable(props: HonorRollTableProps) {
  const { entries, isSelected, previewed, isBusy, onToggle, onToggleAll, onPreview } = props
  const [removing, setRemoving] = useState<string | null>(null)

  const handleRowClick = (event: MouseEvent, student: string) => {
    if (!(event.target as HTMLElement).closest('input, button, label')) onPreview(student)
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-white">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg)]">
            <th scope="col" className="w-10 py-2.5 pr-2 pl-4">
              <input
                type="checkbox"
                aria-label="Tout sélectionner"
                checked={entries.every((entry) => isSelected(entry.student))}
                onChange={onToggleAll}
                className="size-4 accent-[var(--color-primary)]"
              />
            </th>
            <th scope="col" className={`${HEAD} w-10 sm:w-14`}>
              Rang
            </th>
            <th scope="col" className={HEAD}>
              Élève
            </th>
            <th scope="col" className={`${HEAD} text-right`}>
              Moyenne
            </th>
            <th scope="col" className={`${HEAD} text-right`}>
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {entries.map((entry) => {
            const { student } = entry
            const name = pupilName(entry)
            return (
              <Fragment key={student}>
                <tr
                  onClick={(event) => handleRowClick(event, student)}
                  className={`cursor-pointer hover:bg-[var(--color-bg)] ${
                    student === previewed ? 'bg-[var(--color-primary-light)]/60' : ''
                  }`}
                >
                  <td className="py-3 pr-2 pl-4">
                    <input
                      type="checkbox"
                      aria-label={`Sélectionner ${name}`}
                      checked={isSelected(student)}
                      onChange={() => onToggle(student)}
                      className="size-4 accent-[var(--color-primary)]"
                    />
                  </td>
                  <td className="px-1.5 py-3 font-medium sm:px-3">{entry.rank}</td>
                  <td className="px-1.5 py-3 sm:px-3">
                    <button
                      type="button"
                      aria-pressed={student === previewed}
                      onClick={() => onPreview(student)}
                      className="flex cursor-pointer items-center gap-3 text-left font-medium"
                    >
                      <span className="flex max-sm:hidden">
                        <PersonAvatar
                          firstName={entry.first_name}
                          lastName={entry.last_name}
                          photoUrl={entry.photo_url}
                        />
                      </span>
                      {name}
                    </button>
                  </td>
                  <td className="px-1.5 py-3 text-right font-medium sm:px-3 whitespace-nowrap tabular-nums">
                    {formatAverage(entry.average)}
                  </td>
                  <td className="py-3 pr-3 pl-1.5 whitespace-nowrap sm:pr-4 sm:pl-3">
                    <div className="flex items-end justify-end gap-x-4 gap-y-3 max-sm:flex-col">
                      <button
                        type="button"
                        aria-label={`Imprimer le tableau de ${name}`}
                        disabled={isBusy}
                        onClick={() => props.onPrint(student)}
                        className={`${ACTION} text-[var(--color-primary)]`}
                      >
                        Imprimer
                      </button>
                      <button
                        type="button"
                        aria-label={`Retirer ${name}`}
                        aria-expanded={removing === student}
                        onClick={() => setRemoving(removing === student ? null : student)}
                        className={`${ACTION} hover:text-[var(--color-danger)] ${
                          removing === student
                            ? 'font-medium text-[var(--color-danger)]'
                            : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        Retirer
                      </button>
                    </div>
                  </td>
                </tr>
                {removing === student && (
                  <tr className="bg-[var(--color-bg)]">
                    <td colSpan={5} className="p-4">
                      <RemovalForm
                        isBusy={isBusy}
                        onCancel={() => setRemoving(null)}
                        onSubmit={(reason) =>
                          props.onRemove(student, reason, () => setRemoving(null))
                        }
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function RemovalForm({
  isBusy,
  onCancel,
  onSubmit,
}: {
  isBusy: boolean
  onCancel: () => void
  onSubmit: (reason: string) => void
}) {
  const id = useId()
  const [reason, setReason] = useState('')
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (reason.trim()) onSubmit(reason.trim())
  }
  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 border-l-2 border-[#f96604] pl-4 sm:ml-4"
    >
      <div>
        <label htmlFor={id} className="mb-1 block text-sm font-medium">
          Motif du retrait{' '}
          <span aria-hidden="true" className="text-[var(--color-danger)]">
            *
          </span>
        </label>
        <input
          id={id}
          required
          autoFocus
          maxLength={200}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Ex. : Comportement en classe, absences répétées..."
          aria-describedby={`${id}-hint`}
          className="min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm"
        />
        <p id={`${id}-hint`} className="mt-1 text-sm text-[var(--color-text-muted)]">
          Le motif reste visible par la direction seulement.
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="danger" isLoading={isBusy} disabled={!reason.trim()}>
          Retirer du tableau
        </Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  )
}
