import type { ReactNode } from 'react'
import { FirstVisitPage } from './FirstVisitPage'
import { useParentConsentsQuery } from './hooks'

/**
 * Tant que le parent n'a pas accepté les conditions en vigueur, aucune page n'est affichée.
 * Une panne de cette lecture ne lui ferme pas son espace : la question revient plus tard.
 */
export function ConsentGate({ children }: { children: ReactNode }) {
  const { data, isPending } = useParentConsentsQuery()
  if (isPending) {
    return (
      <p className="p-6 text-sm text-[var(--color-text-muted)]" role="status">
        Chargement de votre espace...
      </p>
    )
  }
  if (data && data.accepted_version !== data.terms_version) {
    return <FirstVisitPage consents={data} />
  }
  return children
}
