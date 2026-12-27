import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert, PaginationBar, StatusText } from '../../components/ui'
import { useSupportRequestsQuery } from '../support/hooks'
import { formatDay, parentStatus } from '../support/labels'
import { SheetLoading, SheetSection } from './ParentSheet'
import { SchoolLabel } from './SchoolLabel'
import { useParentSchools } from './schools'

/** Taille d'une page du serveur. */
const PAGE_SIZE = 20

export function ParentSupportList({ onOpen }: { onOpen: (id: string) => void }) {
  const [page, setPage] = useState(1)
  const query = useSupportRequestsQuery('parent', { page })
  const { hasSeveral } = useParentSchools()
  const requests = query.data?.results ?? []

  return (
    <SheetSection title="Mes demandes">
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <SheetLoading>Chargement de vos demandes...</SheetLoading>
      ) : requests.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">
          Vous n’avez encore rien écrit à l’école.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-ruling)]">
          {requests.map((request) => {
            const status = parentStatus(request)
            return (
              <li key={request.id}>
                <button
                  type="button"
                  onClick={() => onOpen(request.id)}
                  className="block w-full cursor-pointer py-4 text-left focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                >
                  {hasSeveral && request.school && (
                    <SchoolLabel schoolId={request.school} name={request.school_name ?? ''} />
                  )}
                  <span className="block text-base font-bold break-words underline-offset-4 hover:underline">
                    {request.subject}
                  </span>
                  <span className="mt-0.5 block truncate text-sm">{request.last_message}</span>
                  <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <StatusText tone={status.tone}>{status.label}</StatusText>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatDay(request.updated_at)}
                      {request.student_name && ` · ${request.student_name}`}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {(query.data?.count ?? 0) > PAGE_SIZE && (
        <PaginationBar
        page={page}
        totalCount={query.data?.count ?? 0}
        pageSize={PAGE_SIZE}
        hasNext={Boolean(query.data?.next)}
        hasPrevious={Boolean(query.data?.previous)}
        onPageChange={setPage}
      />
      )}
    </SheetSection>
  )
}
