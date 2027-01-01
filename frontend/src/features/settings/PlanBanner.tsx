import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { abandonYearPlan } from '../../api/resources/yearPlans'
import type { PlanRowDto } from '../../api/types/yearPlans'
import { Alert, Button, Modal } from '../../components/ui'
import { dayAndMonth } from '../../utils/week'
import { STEPS } from '../newYear/answers'
import { useSchoolMutation } from '../newYear/hooks'
import { RowAction } from './RowAction'

/** Préparation d'année laissée en cours. */
export function PlanBanner({ plan }: { plan: PlanRowDto }) {
  const abandon = useSchoolMutation(abandonYearPlan)
  const [isAsking, setIsAsking] = useState(false)
  return (
    <section
      aria-label={`Préparation de ${plan.label}`}
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-primary-light)]/50 p-4 text-sm"
    >
      <div className="min-w-56 flex-1">
        <p className="font-semibold">Préparation de {plan.label}</p>
        <p className="text-[var(--color-text-muted)]">
          Commencée le {dayAndMonth(plan.created_at.slice(0, 10))}, arrêtée à l’étape {plan.step}{' '}
          sur 6 : {STEPS[plan.step - 1]!.name}.
        </p>
      </div>
      <Link
        to={`/settings/new-year/${plan.id}`}
        className="inline-flex min-h-11 items-center rounded-lg border border-[var(--color-border)] bg-white px-4 font-medium hover:bg-[var(--color-surface-muted)]"
      >
        Reprendre
      </Link>
      <RowAction onClick={() => setIsAsking(true)}>Abandonner</RowAction>

      <Modal
        isOpen={isAsking}
        onClose={() => setIsAsking(false)}
        title={`Abandonner la préparation de ${plan.label}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAsking(false)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              isLoading={abandon.isPending}
              onClick={() => abandon.mutate(plan.id)}
            >
              Abandonner
            </Button>
          </>
        }
      >
        {abandon.error && <Alert variant="danger">{getHumanErrorMessage(abandon.error)}</Alert>}
        <p className="text-sm">
          Vos réponses et vos décisions sur les élèves seront perdues. L’année en cours ne change
          pas.
        </p>
      </Modal>
    </section>
  )
}
