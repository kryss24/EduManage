import { useId } from 'react'
import type { RulesPanelProps } from './SchoolRulesPanels'
import { FIELD_CLASS } from './SettingFields'

const TITLE = 'font-cursive text-xl leading-loose text-[var(--color-brand-navy)]'
const MUTED = 'text-sm text-[var(--color-text-muted)]'

/** Quand un cours de vacataire compte, et ce qui est proposé pour un salaire fixe. */
export function HoursPanel({ draft, errors, onChange }: RulesPanelProps) {
  const id = useId()
  return (
    <div className="max-w-3xl space-y-8">
      <section aria-labelledby={`${id}-hourly`}>
        <h2 id={`${id}-hourly`} className={TITLE}>
          Enseignants payés à l’heure
        </h2>
        <p className={MUTED}>
          Une heure est proposée à la validation quand le cours était prévu, que l’arrivée de
          l’enseignant est notée et que l’appel est terminé. Compris dans l’offre Premium, avec le
          pointage activé.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <label htmlFor={`${id}-late`}>
            Ne pas compter le cours si l’enseignant arrive plus de
          </label>
          <input
            id={`${id}-late`}
            inputMode="numeric"
            value={draft.uncounted_after_minutes}
            onChange={(event) => onChange({ uncounted_after_minutes: event.target.value })}
            aria-invalid={errors.uncounted_after_minutes ? true : undefined}
            aria-describedby={`${id}-late-unit ${id}-late-hint`}
            className={`${FIELD_CLASS} max-w-20 text-center`}
          />
          <span id={`${id}-late-unit`}>minutes après le début</span>
        </div>
        {errors.uncounted_after_minutes && (
          <p role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
            {errors.uncounted_after_minutes}
          </p>
        )}
        <p id={`${id}-late-hint`} className={`mt-2 ${MUTED}`}>
          La direction peut toujours valider ce cours à la main.
        </p>
      </section>
      <section aria-labelledby={`${id}-fixed`}>
        <h2 id={`${id}-fixed`} className={TITLE}>
          Enseignants à salaire fixe
        </h2>
        <label className="mt-1 flex cursor-pointer gap-3 py-1.5 text-sm font-medium">
          <input
            type="checkbox"
            checked={draft.suggest_deductions}
            aria-describedby={`${id}-deduction-hint`}
            onChange={(event) => onChange({ suggest_deductions: event.target.checked })}
            className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]"
          />
          Proposer une retenue pour les cours non faits
        </label>
        <p id={`${id}-deduction-hint`} className={`pl-8 ${MUTED}`}>
          Le montant proposé est le salaire du mois divisé par les heures prévues, multiplié par les
          heures non faites. La direction accepte, modifie ou refuse chaque retenue.
        </p>
        <div className="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-primary-light)]/50 p-4 text-sm">
          <p className="font-medium text-[var(--color-text-muted)]">Exemple</p>
          <p className="mt-1">
            90 000 FCFA pour 120 heures prévues : 2 heures non faites, 1 500 FCFA proposés.
          </p>
        </div>
      </section>
    </div>
  )
}
