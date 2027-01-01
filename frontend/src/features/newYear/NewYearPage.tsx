import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert } from '../../components/ui'
import { useYearPlanQuery } from './hooks'
import { Promotion } from './Promotion'
import { Wizard } from './Wizard'

/** Préparation de l'année suivante ; une fois l'année créée, passage des élèves. */
export function NewYearPage() {
  const plan = useParams().id!
  const { data, error } = useYearPlanQuery(plan)
  if (!data) {
    return (
      <div className="space-y-5">
        <Link
          to="/settings?tab=general"
          className="text-action text-sm text-[var(--color-primary)]"
        >
          ← Retour aux paramètres
        </Link>
        {error ? (
          <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
        ) : (
          <p role="status" className="text-sm text-[var(--color-text-muted)]">
            Chargement de la préparation...
          </p>
        )}
      </div>
    )
  }
  return data.year ? <Promotion key={plan} plan={data} /> : <Wizard key={plan} plan={data} />
}
