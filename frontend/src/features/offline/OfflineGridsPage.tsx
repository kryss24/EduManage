import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { Button, Modal } from '../../components/ui'
import { formatDateTimeFr } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useSelectSchool } from '../teacherSchools/hooks'
import { countPending, deleteGrid, type OfflineConflict, type OfflineGrid } from './db'
import { resolveConflict, syncPending } from './sync'
import { useIsOnline, useOfflineGrids } from './useOfflineGrids'

const SECTION_TITLE = 'font-cursive text-lg leading-loose text-[var(--color-brand-navy)]'

function gridTitle(grid: OfflineGrid) {
  return `${grid.subject.name}, ${grid.classroom_name}, séquence ${grid.sequence.number}`
}

function gridStatus(grid: OfflineGrid) {
  const waiting = Object.keys(grid.edits).length
  const parts = []
  if (waiting > 0) parts.push(`${waiting} note${waiting > 1 ? 's' : ''} en attente`)
  if (grid.conflicts.length > 0) {
    parts.push(`${grid.conflicts.length} note${grid.conflicts.length > 1 ? 's' : ''} à départager`)
  }
  return parts.length > 0 ? parts.join(', ') : 'Prête, rien à envoyer'
}

export function OfflineGridsPage() {
  const { user, school } = useAuth()
  const selectSchool = useSelectSchool()
  const isOnline = useIsOnline()
  const grids = useOfflineGrids()
  const [isSyncing, setIsSyncing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<OfflineGrid | null>(null)
  const hasSeveralSchools = new Set([school?.id, ...grids.map((g) => g.school?.id)]).size > 1
  const waiting = grids.reduce((sum, g) => sum + Object.keys(g.edits).length, 0)
  const withConflicts = grids.filter((g) => g.conflicts.length > 0)

  const handleSync = async () => {
    if (!user) return
    setIsSyncing(true)
    setMessage(null)
    const answered = await syncPending(user.id, { force: true })
    setIsSyncing(false)
    setMessage(
      answered
        ? 'Synchronisation terminée.'
        : 'Le serveur ne répond pas. Vos notes restent ici et repartiront toutes seules.',
    )
  }

  const handleResolve = async (
    grid: OfflineGrid,
    conflict: OfflineConflict,
    choice: 'local' | 'server',
  ) => {
    await resolveConflict(grid.key, conflict.student, choice)
    if (choice === 'local' && user) await syncPending(user.id, { force: true })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            to="/grades"
            className="text-sm font-medium text-[var(--color-primary)] hover:underline"
          >
            ← Retour aux notes
          </Link>
          <h1 className="mt-2 text-2xl">Mes grilles hors connexion</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Effacées de cet appareil après l’envoi, à la déconnexion ou au bout de 24 h.
          </p>
        </div>
        {waiting > 0 && (
          <Button disabled={!isOnline} isLoading={isSyncing} onClick={() => void handleSync()}>
            Synchroniser maintenant
          </Button>
        )}
      </div>

      <p role="status" className="text-sm">
        {message}
      </p>

      <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
        {grids.length === 0 ? (
          <p className="p-6 text-sm text-[var(--color-text-muted)]">
            Aucune grille sur cet appareil. Ouvrez une grille de saisie avec du réseau, puis
            choisissez « Préparer hors connexion ».
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-ruling)]">
            {grids.map((grid) => (
              <li
                key={grid.key}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4 sm:px-6"
              >
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[var(--color-brand-navy)]">
                    {gridTitle(grid)}
                  </h2>
                  {hasSeveralSchools && grid.school && (
                    <p className="text-sm font-medium">{grid.school.name}</p>
                  )}
                  <p className="text-sm">{gridStatus(grid)}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {countPending(grid) > 0 ? 'À envoyer avant le' : 'Disponible jusqu’au'}{' '}
                    {formatDateTimeFr(new Date(grid.expires_at).toISOString())}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                  <Link
                    to={`/grades/entry?subject=${grid.subject.id}&sequence=${grid.sequence.id}`}
                    aria-label={`Ouvrir ${gridTitle(grid)}`}
                    onClick={() => {
                      // La grille s'ouvre toujours dans sa propre école
                      if (grid.school && grid.school.id !== school?.id) selectSchool(grid.school)
                    }}
                    className="text-action text-[var(--color-action)]"
                  >
                    Ouvrir
                  </Link>
                  <button
                    type="button"
                    aria-label={`Retirer de l’appareil : ${gridTitle(grid)}`}
                    onClick={() =>
                      countPending(grid) > 0 ? setToDelete(grid) : void deleteGrid(grid.key)
                    }
                    className="text-action text-[var(--color-danger)]"
                  >
                    Retirer de l’appareil
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {withConflicts.length > 0 && (
        <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-6">
          <h2 className={SECTION_TITLE}>Notes à départager</h2>
          <p className="text-sm text-[var(--color-text-muted)]">
            Rien n’est remplacé sans votre choix.
          </p>
          {withConflicts.map((grid) => (
            <div key={grid.key} className="mt-4">
              <h3 className="text-sm font-semibold">{gridTitle(grid)}</h3>
              <ul className="mt-1 divide-y divide-[var(--color-ruling)]">
                {grid.conflicts.map((conflict) => (
                  <ConflictLine
                    key={conflict.student}
                    name={grid.rows.find((r) => r.student === conflict.student)?.name ?? 'Élève'}
                    conflict={conflict}
                    isOnline={isOnline}
                    onResolve={(choice) => void handleResolve(grid, conflict, choice)}
                  />
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      <Modal
        isOpen={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Retirer une grille non envoyée"
      >
        {toDelete && (
          <>
            <p className="text-sm">
              {gridTitle(toDelete)} : {gridStatus(toDelete)}. Ces notes seront perdues.
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setToDelete(null)}>
                Garder la grille
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  void deleteGrid(toDelete.key)
                  setToDelete(null)
                }}
              >
                Effacer ces notes
              </Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}

function gradeText(value: number | null) {
  return value === null ? 'aucune' : formatGradeNumber(value)
}

function ConflictLine({
  name,
  conflict,
  isOnline,
  onResolve,
}: {
  name: string
  conflict: OfflineConflict
  isOnline: boolean
  onResolve: (choice: 'local' | 'server') => void
}) {
  const mine = gradeText(conflict.local_value)
  const theirs = gradeText(conflict.server_value)
  const isNewer = conflict.code === 'newer_value'

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 text-sm">
      <div className="min-w-0">
        <p className="font-medium">{name}</p>
        <p className="text-xs text-[var(--color-text-muted)]">
          {isNewer
            ? `Modifiée à l’école entre-temps${
                conflict.server_updated_at
                  ? `, le ${formatDateTimeFr(conflict.server_updated_at)}`
                  : ''
              }.`
            : conflict.code === 'sequence_locked'
              ? 'Séquence déjà soumise : demandez à la direction de la rouvrir, puis réessayez.'
              : (conflict.message ?? 'Note refusée par le serveur.')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={!isOnline}
          aria-label={`${isNewer ? 'Garder' : 'Réessayer'} ma note : ${mine}, ${name}`}
          onClick={() => onResolve('local')}
        >
          {isNewer ? 'Garder' : 'Réessayer'} ma note : {mine}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Prendre la note de l’école : ${theirs}, ${name}`}
          onClick={() => onResolve('server')}
        >
          Prendre la note de l’école : {theirs}
        </Button>
      </div>
    </li>
  )
}
