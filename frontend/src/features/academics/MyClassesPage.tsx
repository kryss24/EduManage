import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert, Badge, Button, Card, CardContent, EmptyState, Input } from '../../components/ui'
import { useClassroomsQuery } from './hooks'

export function MyClassesPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const query = useClassroomsQuery({
    page,
    page_size: 12,
    search: search.trim() || undefined,
    ordering: 'level__order',
  })

  const classrooms = query.data?.results ?? []
  const totalCount = query.data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / 12))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Mes classes</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Classes auxquelles vous êtes affecté pour l’année scolaire en cours.
        </p>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex-1 max-w-md">
            <Input
              label="Rechercher une classe"
              placeholder="Nom de la classe..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <p className="text-xs text-[var(--color-text-muted)]">
            {totalCount} {totalCount > 1 ? 'classes assignées' : 'classe assignée'}
          </p>
        </CardContent>
      </Card>

      {query.isError && <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>}

      {query.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement de vos classes...
        </p>
      ) : classrooms.length === 0 ? (
        <EmptyState
          title="Aucune classe assignée"
          description="Aucune classe ne correspond à votre recherche ou aucune affectation n'est enregistrée."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {classrooms.map((classroom) => (
              <Card key={classroom.id} className="overflow-hidden">
                <div className="h-20 bg-sky-100 border-b border-[var(--color-border)] px-5 flex items-center justify-between">
                  <div>
                    <Badge variant="info">{classroom.level_name}</Badge>
                    <h2 className="mt-1 text-lg font-bold text-[var(--color-text)]">
                      {classroom.name}
                    </h2>
                  </div>
                  <Badge variant="neutral">{classroom.academic_year_label}</Badge>
                </div>
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-[var(--color-text-muted)]">Élèves</p>
                    <p className="text-base font-semibold text-[var(--color-text)]">
                      {classroom.students_count}
                    </p>
                  </div>
                  <Link
                    to={`/classrooms/${classroom.id}`}
                    className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Consulter →
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Précédent
              </Button>
              <span className="text-xs text-[var(--color-text-muted)]">
                Page {page} sur {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Suivant
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
