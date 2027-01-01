import { useState } from 'react'
import { Link } from 'react-router-dom'
import { enrollPupils } from '../../api/resources/yearPlans'
import { getHumanErrorMessage } from '../../api/errors'
import type { YearPlanDto } from '../../api/types/yearPlans'
import { Alert, Button } from '../../components/ui'
import { RowAction } from '../settings/RowAction'
import { plural } from './answers'
import { useSchoolMutation } from './hooks'
import { PupilsReview } from './PupilsReview'
import { PupilsStep } from './PupilsStep'
import { useAnswers } from './useAnswers'

/** L'année existe déjà : il ne reste qu'à faire passer les élèves, en une ou plusieurs fois. */
export function Promotion({ plan }: { plan: YearPlanDto }) {
  const { answers, change, saveAll, isSaving, error } = useAnswers(plan)
  const enroll = useSchoolMutation(enrollPupils)
  const [showRules, setShowRules] = useState(false)

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/settings?tab=general"
          className="text-action text-sm text-[var(--color-primary)]"
        >
          ← Retour aux paramètres
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Faire passer les élèves</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          De {plan.source_label} à {answers.label}. Un élève déjà réinscrit garde sa classe.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 sm:p-6">
        {showRules ? (
          <div className="space-y-7">
            <PupilsStep
              plan={plan}
              answers={answers}
              change={change}
              onReview={() => void saveAll().then((saved) => saved && setShowRules(false))}
            />
          </div>
        ) : (
          <>
            <RowAction onClick={() => setShowRules(true)}>Changer les règles</RowAction>
            <div className="mt-3">
              <PupilsReview planId={plan.id} levels={plan.levels} onlyUndecided={false} />
            </div>
          </>
        )}
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {enroll.error && <Alert variant="danger">{getHumanErrorMessage(enroll.error)}</Alert>}
      {enroll.data && (
        <Alert variant="success">
          {enroll.data.enrolled === 0
            ? 'Aucun nouvel élève à réinscrire.'
            : `${plural(enroll.data.enrolled, 'élève réinscrit', 'élèves réinscrits')} en ${answers.label}.`}
          {enroll.data.undecided > 0 && ` ${enroll.data.undecided} à décider.`}
        </Alert>
      )}
      {!showRules && (
        <Button
          isLoading={enroll.isPending}
          disabled={isSaving}
          onClick={() => enroll.mutate(plan.id)}
        >
          Réinscrire les élèves décidés
        </Button>
      )}
    </div>
  )
}
