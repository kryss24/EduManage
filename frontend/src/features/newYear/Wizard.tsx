import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { createPlannedYear } from '../../api/resources/yearPlans'
import type { YearCreatedDto, YearPlanDto } from '../../api/types/yearPlans'
import { Alert, Button, DividerTabs } from '../../components/ui'
import { RowAction } from '../settings/RowAction'
import { plural, STEPS } from './answers'
import { ClassesStep } from './ClassesStep'
import { FeesStep } from './FeesStep'
import { useSchoolMutation } from './hooks'
import { LaunchStep } from './LaunchStep'
import { PupilsReview } from './PupilsReview'
import { PupilsStep } from './PupilsStep'
import { TeachersStep } from './TeachersStep'
import { useAnswers } from './useAnswers'
import { YearStep } from './YearStep'

const BACK = '/settings?tab=general'

function createdMessage({ label, is_active, skipped_lessons }: YearCreatedDto): string {
  const skipped =
    skipped_lessons > 0
      ? ` ${plural(skipped_lessons, 'cours', 'cours')} à replacer : deux tombaient à la même heure.`
      : ''
  return `L’année ${label} est créée${is_active ? ' et activée' : ''}.${skipped}`
}

/** Six étapes de questions. Chaque changement d'étape enregistre les réponses. */
export function Wizard({ plan }: { plan: YearPlanDto }) {
  const navigate = useNavigate()
  const { answers, change, saveAll, hasEdits, isSaving, error, setError } = useAnswers(plan)
  const create = useSchoolMutation(createPlannedYear)
  const [step, setStep] = useState(String(plan.step))
  const [review, setReview] = useState<'all' | 'undecided' | null>(null)
  const index = Number(step)

  const open = async (target: string, pupils: typeof review = null) => {
    if (!(await saveAll(Number(target)))) return
    setStep(target)
    setReview(pupils)
    window.scrollTo({ top: 0 })
  }

  const quit = async () => {
    if (await saveAll(index)) navigate(BACK)
  }

  const finish = async () => {
    if (hasEdits && !(await saveAll(6))) return
    try {
      const created = await create.mutateAsync(plan.id)
      navigate(BACK, { replace: true, state: { message: createdMessage(created) } })
    } catch (reason) {
      setError(getHumanErrorMessage(reason))
    }
  }

  const props = { plan, answers, change }
  return (
    <div className="space-y-5 pb-14">
      <div>
        {review ? (
          <RowAction onClick={() => setReview(null)}>← Retour aux règles</RowAction>
        ) : (
          <Link to={BACK} className="text-action text-sm text-[var(--color-primary)]">
            ← Retour aux paramètres
          </Link>
        )}
        <h1 className="mt-2 text-2xl font-bold">Nouvelle année scolaire</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          {step === '1' ? 'Répondez aux questions.' : `Année ${answers.label}.`} Rien n’est créé
          avant le résumé final.
        </p>
      </div>

      <DividerTabs
        label="Étapes"
        tabs={STEPS}
        active={step}
        onChange={(target) => void open(target)}
      >
        <div className="space-y-7">
          {step === '1' && <YearStep {...props} />}
          {step === '2' && <ClassesStep {...props} />}
          {step === '3' && <TeachersStep {...props} />}
          {step === '4' && <FeesStep {...props} />}
          {step === '5' &&
            (review ? (
              <PupilsReview
                planId={plan.id}
                levels={plan.levels}
                onlyUndecided={review === 'undecided'}
              />
            ) : (
              <PupilsStep {...props} onReview={() => void open('5', 'all')} />
            ))}
          {step === '6' && (
            <LaunchStep
              {...props}
              onEdit={(target) => void open(target)}
              onReview={() => void open('5', 'undecided')}
            />
          )}
        </div>
      </DividerTabs>

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="flex flex-wrap gap-3">
        {index > 1 && (
          <Button
            variant="secondary"
            disabled={isSaving}
            onClick={() => void open(String(index - 1))}
          >
            Précédent
          </Button>
        )}
        <Button variant="secondary" disabled={isSaving} onClick={() => void quit()}>
          Enregistrer et quitter
        </Button>
        <span className="flex-1" />
        {index < 6 ? (
          <Button isLoading={isSaving} onClick={() => void open(String(index + 1))}>
            Suivant
          </Button>
        ) : (
          <Button
            isLoading={create.isPending}
            disabled={plan.blockers.length > 0}
            onClick={() => void finish()}
          >
            Créer l’année {answers.label}
          </Button>
        )}
      </div>
    </div>
  )
}
