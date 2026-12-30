import { useId, type ReactNode } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import * as api from '../../api/resources/timetable'
import type { ScheduleSettingsDto } from '../../api/types/timetable'
import { Alert } from '../../components/ui'
import { DAY_NAMES } from '../../utils/week'
import { useScheduleSettingsQuery, useTimetableMutation } from './hooks'
import { PeriodsTable } from './PeriodsTable'
import { RoomsTable } from './RoomsTable'

/** Jours, plages et salles. Chaque changement est enregistré aussitôt. */
export function ScheduleSettingsPanel() {
  const query = useScheduleSettingsQuery()
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des horaires...
      </p>
    )
  }
  const { periods, rooms } = query.data
  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h2 className="font-cursive text-xl leading-relaxed text-[var(--color-brand-navy)]">
          Horaires et salles
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Ils servent à construire l’emploi du temps des classes. Chaque changement est enregistré
          aussitôt.
        </p>
      </div>
      <SchoolDays settings={query.data} />
      <Section title="Plages horaires">
        <PeriodsTable periods={periods} />
      </Section>
      <Section title="Salles">
        <RoomsTable rooms={rooms} />
      </Section>
    </div>
  )
}

function SchoolDays({ settings: { school_days } }: { settings: ScheduleSettingsDto }) {
  const save = useTimetableMutation(api.updateSchoolDays)
  // Le dimanche n'est proposé qu'à l'école qui l'utilise déjà
  const days = DAY_NAMES.map((name, index) => ({ name, day: index + 1 })).filter(
    ({ day }) => day < 7 || school_days.includes(7),
  )
  return (
    <Section title="Jours de cours">
      <div role="group" aria-label="Jours de cours" className="flex flex-wrap gap-x-6 gap-y-1">
        {days.map(({ name, day }) => {
          const isChecked = school_days.includes(day)
          return (
            <label key={day} className="flex min-h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isChecked}
                disabled={save.isPending || (isChecked && school_days.length === 1)}
                onChange={() =>
                  save.mutate(
                    isChecked ? school_days.filter((d) => d !== day) : [...school_days, day],
                  )
                }
                className="size-4 accent-[var(--color-primary)]"
              />
              {name}
            </label>
          )
        })}
      </div>
      {save.isError && <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>}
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
