import { useId, useState, type ReactNode } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import * as api from '../../api/resources/timetable'
import type { ScheduleSettingsDto } from '../../api/types/timetable'
import { Alert, Button } from '../../components/ui'
import { DAY_NAMES } from '../../utils/week'
import { useScheduleSettingsQuery, useTimetableMutation } from './hooks'
import { PeriodsTable } from './PeriodsTable'
import { RoomsTable } from './RoomsTable'
import { byStart, put, scheduleChanges } from './scheduleDraft'

interface Props {
  /** Réglages modifiés, gardés par la page quand on change d'onglet ; `null` sans changement */
  draft: ScheduleSettingsDto | null
  onDraft: (draft: ScheduleSettingsDto | null) => void
}

/** Jours, plages et salles : rien n'est envoyé avant « Enregistrer ». */
export function ScheduleSettingsPanel({ draft, onDraft }: Props) {
  const query = useScheduleSettingsQuery()
  const save = useTimetableMutation(api.saveScheduleSettings)
  const [edited, setEdited] = useState<string | null>(null)
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des horaires...
      </p>
    )
  }
  const saved = query.data
  const shown = draft ?? saved
  const changes = scheduleChanges(saved, shown)
  const change = (part: Partial<ScheduleSettingsDto>) => {
    const next = { ...shown, ...part }
    save.reset()
    setEdited(null)
    onDraft(scheduleChanges(saved, next) && next)
  }
  const cancel = () => {
    save.reset()
    setEdited(null)
    onDraft(null)
  }
  const table = { edited, onEdit: setEdited }
  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h2 className="font-cursive text-xl leading-relaxed text-[var(--color-brand-navy)]">
          Horaires et salles
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Ils servent à construire l’emploi du temps des classes.
        </p>
      </div>
      <SchoolDays days={shown.school_days} onChange={(school_days) => change({ school_days })} />
      <Section title="Plages horaires">
        <PeriodsTable
          {...table}
          rows={shown.periods}
          onSave={(row) => change({ periods: put(shown.periods, row).sort(byStart) })}
          onDelete={(id) => change({ periods: shown.periods.filter((p) => p.id !== id) })}
        />
      </Section>
      <Section title="Salles">
        <RoomsTable
          {...table}
          rows={shown.rooms}
          onSave={(row) => change({ rooms: put(shown.rooms, row) })}
        />
      </Section>
      <div className="space-y-3 border-t border-[var(--color-ruling)] pt-6">
        {save.isError && <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            // Une ligne ouverte serait perdue : elle se valide ou s'annule d'abord
            disabled={!changes || edited !== null}
            isLoading={save.isPending}
            onClick={() => changes && save.mutate(changes, { onSuccess: () => onDraft(null) })}
          >
            Enregistrer
          </Button>
          <Button
            variant="secondary"
            disabled={save.isPending || (!changes && edited === null)}
            onClick={cancel}
          >
            Annuler
          </Button>
          <p aria-live="polite" className="text-sm text-[var(--color-text-muted)]">
            {edited !== null
              ? 'Validez ou annulez d’abord la ligne ouverte.'
              : changes
                ? 'Changements pas encore enregistrés.'
                : save.isSuccess && 'Horaires et salles enregistrés.'}
          </p>
        </div>
      </div>
    </div>
  )
}

function SchoolDays({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  // Le dimanche n'est proposé qu'à l'école qui l'utilise déjà
  const [hasSunday] = useState(days.includes(7))
  const choices = DAY_NAMES.map((name, index) => ({ name, day: index + 1 })).filter(
    ({ day }) => day < 7 || hasSunday,
  )
  return (
    <Section title="Jours de cours">
      <div role="group" aria-label="Jours de cours" className="flex flex-wrap gap-x-6 gap-y-1">
        {choices.map(({ name, day }) => {
          const isChecked = days.includes(day)
          return (
            <label key={day} className="flex min-h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isChecked}
                disabled={isChecked && days.length === 1}
                onChange={() =>
                  onChange(isChecked ? days.filter((d) => d !== day) : [...days, day].sort())
                }
                className="size-4 accent-[var(--color-primary)]"
              />
              {name}
            </label>
          )
        })}
      </div>
    </Section>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="border-t border-[var(--color-ruling)] pt-6">
      <h3 id={id} className="mb-3 text-lg font-semibold">
        {title}
      </h3>
      {children}
    </section>
  )
}
