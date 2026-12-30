import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import * as api from '../../api/resources/timetable'
import type { PeriodDto } from '../../api/types/timetable'
import { Alert, Button } from '../../components/ui'
import { useTimetableMutation } from './hooks'
import { RowAction, SettingsTable } from './SettingsTable'

const FIELD =
  'min-h-10 w-full min-w-28 rounded-lg border border-[var(--color-border)] bg-white px-2 text-sm'

export function PeriodsTable({ periods }: { periods: PeriodDto[] }) {
  /** Ligne en cours de saisie : son identifiant, ou `new`. */
  const [edited, setEdited] = useState<string | null>(null)
  const remove = useTimetableMutation(api.deletePeriod)
  const close = () => setEdited(null)
  return (
    <div className="space-y-3">
      {remove.isError && <Alert variant="danger">{getHumanErrorMessage(remove.error)}</Alert>}
      <SettingsTable
        caption="Plages horaires"
        columns={['Nom', 'Début', 'Fin', 'Type', 'Actions']}
      >
        {periods.map((period) =>
          edited === period.id ? (
            <PeriodForm key={period.id} period={period} onClose={close} />
          ) : (
            <tr key={period.id}>
              <td className="px-4 py-3 font-medium">{period.name}</td>
              <td className="px-4 py-3 tabular-nums">{period.start_time}</td>
              <td className="px-4 py-3 tabular-nums">{period.end_time}</td>
              <td className="px-4 py-3">{period.is_break ? 'Pause' : 'Cours'}</td>
              <td className="space-x-4 px-4 py-3 whitespace-nowrap">
                <RowAction
                  label="Modifier"
                  target={period.name}
                  onClick={() => setEdited(period.id)}
                />
                <RowAction
                  label="Supprimer"
                  target={period.name}
                  danger
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(period.id)}
                />
              </td>
            </tr>
          ),
        )}
        {edited === 'new' && <PeriodForm onClose={close} />}
      </SettingsTable>
      {edited !== 'new' && (
        <button
          type="button"
          onClick={() => setEdited('new')}
          className="text-action text-sm text-[var(--color-primary)]"
        >
          Ajouter une plage
        </button>
      )}
    </div>
  )
}

const EMPTY = { name: '', start_time: '', end_time: '', is_break: false }

function PeriodForm({ period, onClose }: { period?: PeriodDto; onClose: () => void }) {
  const [draft, setDraft] = useState(period ?? EMPTY)
  const save = useTimetableMutation(api.savePeriod)
  const isComplete = draft.name.trim() && draft.start_time && draft.end_time
  const edit = (changes: Partial<PeriodDto>) => setDraft((d) => ({ ...d, ...changes }))
  const timeField = (key: 'start_time' | 'end_time', label: string) => (
    <td className="px-2 py-2">
      <input
        type="time"
        aria-label={label}
        value={draft[key]}
        onChange={(event) => edit({ [key]: event.target.value })}
        className={FIELD}
      />
    </td>
  )
  return (
    <>
      <tr className="bg-[var(--color-primary-light)]/40">
        <td className="px-2 py-2">
          <input
            aria-label="Nom de la plage"
            maxLength={50}
            value={draft.name}
            onChange={(event) => edit({ name: event.target.value })}
            className={FIELD}
          />
        </td>
        {timeField('start_time', 'Début')}
        {timeField('end_time', 'Fin')}
        <td className="px-2 py-2">
          <select
            aria-label="Type"
            value={draft.is_break ? 'break' : 'lesson'}
            onChange={(event) => edit({ is_break: event.target.value === 'break' })}
            className={FIELD}
          >
            <option value="lesson">Cours</option>
            <option value="break">Pause</option>
          </select>
        </td>
        <td className="space-x-2 px-2 py-2 whitespace-nowrap">
          <Button
            size="sm"
            disabled={!isComplete}
            isLoading={save.isPending}
            onClick={() => save.mutate(draft, { onSuccess: onClose })}
          >
            {period ? 'Enregistrer' : 'Ajouter'}
          </Button>
          <Button size="sm" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
        </td>
      </tr>
      {save.isError && (
        <tr>
          <td colSpan={5} className="p-2">
            <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>
          </td>
        </tr>
      )}
    </>
  )
}
