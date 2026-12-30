import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  HonorRollFrequency,
  HonorRollSettingsDto,
  HonorRollSettingsInput,
} from '../../api/types/honorRolls'
import { Alert, Button } from '../../components/ui'
import { parseGradeInput, toGradeInputText } from '../../utils/gradeCalculations'
import { useSchoolContent } from '../templates/useSchoolContent'
import { useHonorRollDesign } from './design'
import { ClassMinimums, MinimumInput } from './ClassMinimums'
import { HonorRollSheet } from './HonorRollSheet'
import { useHonorRollSettingsQuery, useSaveHonorRollSettings } from './hooks'

const FREQUENCIES: [HonorRollFrequency, string][] = [
  ['SEQUENCE', 'Chaque séquence'],
  ['TRIMESTER', 'Chaque trimestre'],
  ['YEAR', 'Une fois par an'],
]

/** Textes saisis ; `null` : la classe suit l'école. */
interface Draft {
  frequency: HonorRollFrequency
  minimum: string
  classrooms: Record<string, string | null>
}

const toDraft = (settings: HonorRollSettingsDto): Draft => ({
  frequency: settings.frequency,
  minimum: toGradeInputText(settings.min_average),
  classrooms: Object.fromEntries(
    settings.classrooms.map(({ id, min_average }) => [
      id,
      min_average === null ? null : toGradeInputText(min_average),
    ]),
  ),
})

const parse = (text: string) => parseGradeInput(text, 0.01).value

export function HonorRollSettingsPanel() {
  const query = useHonorRollSettingsQuery()
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des conditions...
      </p>
    )
  }
  return <SettingsForm settings={query.data} />
}

function SettingsForm({ settings }: { settings: HonorRollSettingsDto }) {
  const schoolId = useId()
  const save = useSaveHonorRollSettings()
  const [draft, setDraft] = useState(() => toDraft(settings))
  const [isChecked, setIsChecked] = useState(false)
  const initial = toDraft(settings)

  const edit = (changes: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...changes }))
    save.reset()
  }
  const changedClasses = settings.classrooms.filter(
    ({ id }) => draft.classrooms[id] !== initial.classrooms[id],
  )
  const hasChanges =
    draft.frequency !== initial.frequency ||
    draft.minimum !== initial.minimum ||
    changedClasses.length > 0
  const isValid = [draft.minimum, ...Object.values(draft.classrooms)].every(
    (text) => text === null || parse(text) !== null,
  )

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    setIsChecked(true)
    if (!isValid) return
    const input: HonorRollSettingsInput = {
      ...(draft.frequency !== initial.frequency && { frequency: draft.frequency }),
      ...(draft.minimum !== initial.minimum && { min_average: parse(draft.minimum)! }),
      ...(changedClasses.length > 0 && {
        classrooms: changedClasses.map(({ id }) => {
          const text = draft.classrooms[id]
          return { id, min_average: typeof text === 'string' ? parse(text) : null }
        }),
      }),
    }
    save.mutate(input, { onSuccess: (saved) => setDraft(toDraft(saved)) })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-8">
      <div>
        <h2 className="font-cursive text-xl leading-relaxed text-[var(--color-brand-navy)]">
          Tableaux d’honneur
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Choisissez quand ils sont remis et à partir de quelle moyenne.
        </p>
      </div>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">Quand le remettre</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {FREQUENCIES.map(([value, label]) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--color-border)] p-4 text-sm font-medium has-checked:border-[var(--color-primary)] has-checked:bg-[var(--color-primary-light)]/50 has-checked:text-[var(--color-primary)] has-checked:ring-1 has-checked:ring-[var(--color-primary)]"
            >
              <input
                type="radio"
                name="honor-roll-frequency"
                checked={draft.frequency === value}
                onChange={() => edit({ frequency: value })}
                className="size-4 accent-[var(--color-primary)]"
              />
              {label}
            </label>
          ))}
        </div>
        <p className="mt-2.5 text-sm text-[var(--color-text-muted)]">
          La liste est prête quand toutes les notes de la période sont publiées.
        </p>
      </fieldset>
      <Section title="Moyenne minimale">
        <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2">
          <label htmlFor={schoolId} className="text-sm font-medium">
            Pour toute l’école
          </label>
          <MinimumInput
            id={schoolId}
            value={draft.minimum}
            isInvalid={isChecked && parse(draft.minimum) === null}
            onChange={(minimum) => edit({ minimum })}
          />
        </div>
        <ClassMinimums
          classrooms={settings.classrooms}
          values={draft.classrooms}
          schoolMinimum={draft.minimum}
          isInvalid={(text) => isChecked && parse(text) === null}
          onChange={(id, text) => edit({ classrooms: { ...draft.classrooms, [id]: text } })}
        />
        <p className="mt-2.5 text-sm text-[var(--color-text-muted)]">
          Les listes déjà créées gardent leur moyenne minimale.
        </p>
      </Section>
      <Section title="Modèle du document">
        <ModelSummary />
      </Section>
      <Section title="Parents">
        <p className="text-sm text-[var(--color-text-muted)]">
          Les parents voient que leur enfant est au tableau d’honneur. Ils ne peuvent pas télécharger
          le document.
        </p>
      </Section>
      {isChecked && !isValid && (
        <Alert variant="danger">Une moyenne minimale est un nombre entre 0 et 20.</Alert>
      )}
      {save.isError && <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>}
      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--color-ruling)] pt-6">
        <Button type="submit" disabled={!hasChanges} isLoading={save.isPending}>
          Enregistrer
        </Button>
        <Button
          variant="secondary"
          disabled={!hasChanges}
          onClick={() => {
            setDraft(initial)
            setIsChecked(false)
          }}
        >
          Annuler
        </Button>
        <p aria-live="polite" className="text-sm font-medium text-[var(--color-success)]">
          {save.isSuccess && !hasChanges && 'Réglages enregistrés.'}
        </p>
      </div>
    </form>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="border-t border-[var(--color-ruling)] pt-6">
      <h3 id={id} className="mb-4 text-lg font-semibold">
        {title}
      </h3>
      {children}
    </section>
  )
}

const LINK = 'text-action text-sm text-[var(--color-primary)]'

function ModelSummary() {
  const design = useHonorRollDesign()
  const school = useSchoolContent()
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="w-48 shrink-0" aria-hidden="true">
        <HonorRollSheet
          design={design}
          school={school}
          pupil={{
            name: 'Awa EXEMPLE',
            matricule: 'EX-2026-0001',
            classroom: 'CM2 A',
            year: '2026-2027',
            average: 16.4,
            rank: 2,
            classSize: 30,
            period: 'T1',
            city: '',
            photo: null,
          }}
        />
      </div>
      <div className="space-y-2">
        <p className="font-medium">{design.name}</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {design.templateId && (
            <Link to={`/settings/templates/${design.templateId}`} className={LINK}>
              Modifier les zones
            </Link>
          )}
          <Link to="/settings?tab=templates" className={LINK}>
            Importer un autre modèle
          </Link>
        </div>
      </div>
    </div>
  )
}
