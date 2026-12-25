import { useDeferredValue, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { SupportStatus } from '../../api/types/support'
import { useAuth } from '../../auth'
import { Alert, PaginationBar } from '../../components/ui'
import { useSupportRequestsQuery } from './hooks'
import { SupportFilters } from './SupportFilters'
import { SupportRequestList } from './SupportRequestList'
import { SupportThreadPanel } from './SupportThreadPanel'

const PAGE_SIZE = 20
const EMPTY: Record<SupportStatus, string> = {
  WAITING_SCHOOL: 'Aucune demande à traiter.',
  WAITING_PARENT: 'Aucune demande n’attend la réponse d’un parent.',
  RESOLVED: 'Aucune demande réglée pour le moment.',
}

/** La direction suit chaque demande jusqu'à l'accord des deux parties. */
export function SupportRequestsPage() {
  const { effectiveSchoolId } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [status, setStatus] = useState<SupportStatus>('WAITING_SCHOOL')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const deferredSearch = useDeferredValue(search.trim())
  const query = useSupportRequestsQuery('school', {
    status,
    search: deferredSearch || undefined,
    page: page > 1 ? page : undefined,
  })
  const requests = query.data?.results ?? []

  // Sur grand écran, la première demande s'ouvre d'elle-même ; sur téléphone, la liste d'abord
  const chosenId = searchParams.get('request')
  const openId = chosenId ?? requests[0]?.id ?? null
  const choose = (id: string | null) => setSearchParams(id ? { request: id } : {})

  const restart = () => {
    setPage(1)
    choose(null)
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl">Demandes des parents</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Un échange reste ouvert tant que l’école et le parent ne l’ont pas tous les deux marqué
          comme réglé.
        </p>
      </div>

      {!effectiveSchoolId ? (
        <Alert variant="info">
          Choisissez une école en haut de la page pour voir les demandes de ses parents.
        </Alert>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:p-6">
          <SupportFilters
            status={status}
            search={search}
            onStatus={(next) => {
              setStatus(next)
              restart()
            }}
            onSearch={(next) => {
              setSearch(next)
              restart()
            }}
          />
          <div className="pt-3 lg:grid lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)] lg:gap-6">
            <section
              aria-label="Liste des demandes"
              className={`border-[var(--color-ruling)] lg:border-r lg:pr-4 ${chosenId ? 'max-lg:hidden' : ''}`}
            >
              {query.isError ? (
                <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
              ) : query.isLoading ? (
                <p role="status" className="py-4 text-sm text-[var(--color-text-muted)]">
                  Chargement des demandes...
                </p>
              ) : requests.length === 0 ? (
                <p className="py-4 text-sm text-[var(--color-text-muted)]">
                  {deferredSearch
                    ? 'Aucune demande ne correspond à cette recherche.'
                    : EMPTY[status]}
                </p>
              ) : (
                <SupportRequestList requests={requests} selectedId={openId} onSelect={choose} />
              )}
              {query.data && query.data.count > PAGE_SIZE && (
                <PaginationBar
                  page={page}
                  pageSize={PAGE_SIZE}
                  totalCount={query.data.count}
                  hasNext={query.data.next !== null}
                  hasPrevious={query.data.previous !== null}
                  onPageChange={(next) => {
                    setPage(next)
                    choose(null)
                  }}
                />
              )}
            </section>
            {openId && (
              <section
                aria-label="Demande ouverte"
                className={`sheet-margin min-w-0 pl-9 ${chosenId ? '' : 'max-lg:hidden'}`}
              >
                <SupportThreadPanel
                  requestId={openId}
                  onBack={() => choose(null)}
                  onBeforeWrite={() => choose(openId)}
                />
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
