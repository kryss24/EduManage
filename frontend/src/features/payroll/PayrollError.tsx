import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth'
import { Alert, EmptyState } from '../../components/ui'

/** Offre sans paie à l'heure, pointage éteint, ou vraie erreur. */
export function PayrollError({ error }: { error: Error }) {
  const isDirection = useAuth().user?.role === 'SCHOOL_ADMIN'
  const code = error instanceof ApiError ? error.code : undefined
  if (code === 'plan_feature_unavailable') {
    return (
      <EmptyState
        title="Paie à l’heure non comprise dans votre offre"
        description="Avec l’offre Premium, les heures des vacataires sont relevées, validées par la direction, puis payées au bon montant."
      />
    )
  }
  if (code === 'check_in_disabled') {
    return (
      <>
        <EmptyState
          title="Aucune heure relevée pour ce mois"
          description="Les heures sont suivies à partir du mois où les enseignants commencent à pointer."
        />
        {isDirection && (
          <p className="text-center">
            <Link
              to="/settings?tab=check-in"
              className="text-action text-sm text-[var(--color-primary)]"
            >
              Voir les réglages du pointage
            </Link>
          </p>
        )}
      </>
    )
  }
  return <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
}
