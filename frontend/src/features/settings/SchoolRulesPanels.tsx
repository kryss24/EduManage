import type { PaymentMethod } from '../../api/types/payments'
import type { GradeStep, SchoolSettingsDto } from '../../api/types/schoolSettings'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import {
  ChoiceSetting,
  FIELD_CLASS,
  SettingsSection,
  SwitchSetting,
  TextAreaSetting,
  TextSetting,
} from './SettingFields'
import type { SettingsDraft, SettingsKey } from './settingsDraft'

export interface RulesPanelProps {
  settings: SchoolSettingsDto
  draft: SettingsDraft
  errors: Partial<Record<SettingsKey, string>>
  onChange: (changes: Partial<SettingsDraft>) => void
}

const GRADE_STEPS: { value: GradeStep; label: string }[] = [
  { value: 0.25, label: 'Au quart (12,25)' },
  { value: 0.5, label: 'Au demi (12,5)' },
  { value: 1, label: 'Entière (12)' },
]

export function SchoolPanel({ settings, draft, errors, onChange }: RulesPanelProps) {
  return (
    <>
      <SettingsSection title="Identité">
        <div className="py-4 text-sm">
          <p className="font-semibold">
            {settings.name}, {settings.city}
          </p>
          <p className="text-[var(--color-text-muted)]">
            Devise {settings.currency} · Fuseau horaire {settings.timezone}. Pour changer ces
            informations, contactez EduManage.
          </p>
        </div>
        <TextSetting
          label="Responsable de l’école"
          hint="Affiché aux parents."
          value={draft.head_name}
          maxLength={100}
          error={errors.head_name}
          onValue={(head_name) => onChange({ head_name })}
        />
        <TextSetting
          label="Fonction"
          hint="Directrice, Directeur, Fondateur…"
          value={draft.head_title}
          maxLength={50}
          error={errors.head_title}
          onValue={(head_title) => onChange({ head_title })}
        />
      </SettingsSection>

      <SettingsSection title="Coordonnées">
        <TextSetting
          label="Adresse"
          hint="Imprimée sur les reçus et affichée aux parents."
          value={draft.address}
          maxLength={200}
          error={errors.address}
          onValue={(address) => onChange({ address })}
        />
        <TextSetting
          label="Téléphone"
          hint="Imprimé sur les reçus. Les parents peuvent appeler d’un geste."
          type="tel"
          value={draft.phone}
          maxLength={20}
          error={errors.phone}
          onValue={(phone) => onChange({ phone })}
        />
        <TextSetting
          label="Adresse e-mail"
          hint="Affichée aux parents."
          type="email"
          value={draft.email}
          maxLength={254}
          error={errors.email}
          onValue={(email) => onChange({ email })}
        />
      </SettingsSection>

      <SettingsSection title="Classes">
        <TextSetting
          label="Capacité habituelle d’une classe"
          hint="Proposée à la création d’une classe, modifiable à chaque fois."
          inputMode="numeric"
          suffix="places"
          value={draft.default_class_capacity}
          error={errors.default_class_capacity}
          onValue={(default_class_capacity) => onChange({ default_class_capacity })}
        />
      </SettingsSection>
    </>
  )
}

export function GradesPanel({ draft, errors, onChange }: RulesPanelProps) {
  const bands = draft.appreciation_bands
  const updateBand = (index: number, change: Partial<(typeof bands)[number]>) =>
    onChange({
      appreciation_bands: bands.map((band, i) => (i === index ? { ...band, ...change } : band)),
    })

  return (
    <>
      <SettingsSection title="Notation">
        <TextSetting
          label="Note de passage"
          hint="Sert au taux de réussite et repère les élèves en difficulté."
          inputMode="decimal"
          suffix="sur 20"
          value={draft.pass_threshold}
          error={errors.pass_threshold}
          onValue={(pass_threshold) => onChange({ pass_threshold })}
        />
        <ChoiceSetting
          label="Précision des notes"
          hint="Vaut pour les prochaines saisies. Les notes existantes ne changent pas."
          type="radio"
          options={GRADE_STEPS}
          selected={[draft.grade_step]}
          error={errors.grade_step}
          onToggle={(grade_step) => onChange({ grade_step })}
        />
      </SettingsSection>

      <section aria-labelledby="bands-title" className="mt-8">
        <h2
          id="bands-title"
          className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]"
        >
          Appréciations
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Écrites à côté des moyennes, y compris celles déjà publiées.
        </p>
        <table className="mt-2 w-full max-w-xl text-left text-sm">
          <thead className="border-b border-[var(--color-ruling)] text-[var(--color-text-muted)]">
            <tr>
              <th scope="col" className="w-28 py-2 pr-3 font-medium">
                À partir de
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Appréciation
              </th>
              <th scope="col" className="w-16 py-2">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-ruling)]">
            {bands.map((band, index) => (
              <tr key={index}>
                <td className="py-2 pr-3">
                  <input
                    aria-label={`Note minimale, ligne ${index + 1}`}
                    inputMode="decimal"
                    value={band.min}
                    onChange={(event) => updateBand(index, { min: event.target.value })}
                    className={FIELD_CLASS}
                  />
                </td>
                <td className="py-2 pr-3">
                  <input
                    aria-label={`Appréciation, ligne ${index + 1}`}
                    value={band.label}
                    maxLength={40}
                    onChange={(event) => updateBand(index, { label: event.target.value })}
                    className={FIELD_CLASS}
                  />
                </td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    aria-label={`Retirer la ligne ${index + 1}`}
                    onClick={() =>
                      onChange({ appreciation_bands: bands.filter((_, i) => i !== index) })
                    }
                    className="text-action min-h-10 text-[var(--color-danger)]"
                  >
                    Retirer
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {errors.appreciation_bands && (
          <p role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
            {errors.appreciation_bands}
          </p>
        )}
        {bands.length < 10 && (
          <button
            type="button"
            onClick={() => onChange({ appreciation_bands: [...bands, { min: '', label: '' }] })}
            className="text-action mt-2 min-h-10 text-sm text-[var(--color-action)]"
          >
            Ajouter une appréciation
          </button>
        )}
      </section>
    </>
  )
}

export function PaymentsPanel({ draft, errors, onChange }: RulesPanelProps) {
  const methods = draft.accepted_payment_methods
  // Ordre fixe : le premier mode accepté est celui proposé au caissier
  const all = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]
  return (
    <>
      <SettingsSection title="Encaissement">
        <ChoiceSetting
          label="Modes de paiement acceptés"
          hint="Le caissier ne peut choisir que ceux-ci."
          type="checkbox"
          options={all.map((value) => ({ value, label: PAYMENT_METHOD_LABELS[value] }))}
          selected={methods}
          error={errors.accepted_payment_methods}
          onToggle={(value) =>
            onChange({
              accepted_payment_methods: all.filter((m) =>
                m === value ? !methods.includes(m) : methods.includes(m),
              ),
            })
          }
        />
        <TextSetting
          label="Délai de grâce"
          hint="Une tranche non payée passe « En retard » après ce délai."
          inputMode="numeric"
          suffix="jours"
          value={draft.overdue_grace_days}
          error={errors.overdue_grace_days}
          onValue={(overdue_grace_days) => onChange({ overdue_grace_days })}
        />
      </SettingsSection>
      <SettingsSection title="Reçus">
        <TextAreaSetting
          label="Mention en bas des reçus"
          hint="Par exemple : « Aucun remboursement après la rentrée. »"
          value={draft.receipt_footer}
          maxLength={200}
          error={errors.receipt_footer}
          onValue={(receipt_footer) => onChange({ receipt_footer })}
        />
      </SettingsSection>
    </>
  )
}

export function ParentsPanel({ draft, onChange }: RulesPanelProps) {
  return (
    <>
      <SettingsSection title="Résultats visibles">
        <SwitchSetting
          label="Montrer le rang de l’élève"
          hint="Le personnel de l’école le voit toujours."
          checked={draft.parents_see_rank}
          onValue={(parents_see_rank) => onChange({ parents_see_rank })}
        />
        <SwitchSetting
          label="Montrer la moyenne de la classe"
          hint="Affichée à côté de la note, pour chaque matière."
          checked={draft.parents_see_class_average}
          onValue={(parents_see_class_average) => onChange({ parents_see_class_average })}
        />
      </SettingsSection>
      <SettingsSection title="Échanges">
        <SwitchSetting
          label="Recevoir les messages des parents"
          hint="Sinon, seules les coordonnées de l’école sont affichées."
          checked={draft.parents_can_write}
          onValue={(parents_can_write) => onChange({ parents_can_write })}
        />
      </SettingsSection>
    </>
  )
}
