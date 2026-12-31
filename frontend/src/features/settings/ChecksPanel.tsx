import { useId } from 'react'
import type { SettingsDraft } from './settingsDraft'
import type { RulesPanelProps } from './SchoolRulesPanels'
import { FIELD_CLASS } from './SettingFields'

const TITLE = 'font-cursive text-xl leading-loose text-[var(--color-brand-navy)]'

type CheckKey = Extract<keyof SettingsDraft, `check_${string}`>

const CHECKS = [
  [
    'check_missing_check_in',
    'Cours sans pointage',
    'l’enseignant n’a pas scanné la salle à l’heure prévue',
  ],
  ['check_missing_roll_call', 'Appel non fait', 'aucun appel enregistré pour le cours'],
  [
    'check_wrong_room',
    'Autre salle scannée',
    'pointage effectué dans une salle différente de l’emploi du temps',
  ],
  [
    'check_left_during_day',
    'Élève présent puis absent le même jour',
    'présent le matin et noté absent l’après-midi',
  ],
  [
    'check_phone_clock',
    'Heure du téléphone à vérifier',
    'décalage détecté sur l’horloge du téléphone',
  ],
  [
    'check_repeated_absences',
    'Absences répétées',
    'cumul d’absences non justifiées sur la période',
  ],
] as const satisfies readonly (readonly [CheckKey, string, string])[]

const CHECKBOX = 'mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]'

/** Ce que l'école dit aux parents, et ce que l'application vérifie pour la direction. */
export function ChecksPanel({ draft, errors, onChange }: RulesPanelProps) {
  const id = useId()
  return (
    <div className="max-w-3xl space-y-8">
      <section aria-labelledby={`${id}-alerts`}>
        <h2 id={`${id}-alerts`} className={TITLE}>
          Alertes aux parents
        </h2>
        <label className="mt-1 flex cursor-pointer gap-3 py-1.5 text-sm font-medium">
          <input
            type="checkbox"
            checked={draft.absence_alerts}
            aria-describedby={`${id}-alerts-hint`}
            onChange={(event) => onChange({ absence_alerts: event.target.checked })}
            className={CHECKBOX}
          />
          Prévenir les parents quand leur enfant est absent ou en retard
        </label>
        <p id={`${id}-alerts-hint`} className="pl-8 text-sm text-[var(--color-text-muted)]">
          Le message part à la fin de l’appel, une seule fois par enfant et par demi-journée.
        </p>
        <div className="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-primary-light)]/50 p-4 text-sm">
          <p className="font-medium text-[var(--color-text-muted)]">Exemple du message</p>
          <p className="mt-1">
            Marie-Claire est notée absente ce matin, mercredi 13 janvier. Vous pouvez envoyer un
            motif à l’école.
          </p>
        </div>
      </section>
      <section aria-labelledby={`${id}-checks`}>
        <h2 id={`${id}-checks`} className={TITLE}>
          Contrôles automatiques
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          L’application cherche ces situations pendant la journée et les met dans Absences, onglet
          À vérifier. Compris dans l’offre Premium.
        </p>
        <div className="mt-3 space-y-2">
          {CHECKS.map(([key, label, detail]) => (
            <label key={key} className="flex cursor-pointer gap-3 py-1.5 text-sm">
              <input
                type="checkbox"
                checked={draft[key]}
                onChange={(event) => onChange({ [key]: event.target.checked })}
                className={CHECKBOX}
              />
              <span>
                <span className="font-medium">{label}</span>
                <span className="text-[var(--color-text-muted)]"> : {detail}</span>
              </span>
            </label>
          ))}
        </div>
        {draft.check_repeated_absences && (
          <div className="mt-1 pl-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <label htmlFor={`${id}-hours`}>Signaler à partir de</label>
              <input
                id={`${id}-hours`}
                inputMode="numeric"
                value={draft.repeated_absence_hours}
                onChange={(event) => onChange({ repeated_absence_hours: event.target.value })}
                aria-invalid={errors.repeated_absence_hours ? true : undefined}
                aria-describedby={`${id}-hours-unit`}
                className={`${FIELD_CLASS} max-w-20 text-center`}
              />
              <span id={`${id}-hours-unit`}>heures non justifiées dans la séquence</span>
            </div>
            {errors.repeated_absence_hours && (
              <p role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
                {errors.repeated_absence_hours}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
