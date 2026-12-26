import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import type { AuthSchool } from '../../types/auth'
import { countPending, type OfflineGrid } from '../offline/db'
import { useOfflineGrids } from '../offline/useOfflineGrids'
import { useOpenSchool, useTeacherSchoolsQuery } from './hooks'

/** Sans réseau, seules les écoles dont une grille est gardée ici peuvent s'ouvrir. */
function schoolsOnDevice(current: AuthSchool, grids: OfflineGrid[]): AuthSchool[] {
  const byId = new Map([[current.id, current]])
  for (const { school } of grids) if (school) byId.set(school.id, school)
  return [...byId.values()]
}

function pendingText(grids: OfflineGrid[], schoolId: string) {
  const count = grids
    .filter((g) => g.school?.id === schoolId)
    .reduce((sum, g) => sum + countPending(g), 0)
  return count > 0 ? `${count} note${count > 1 ? 's' : ''} à envoyer` : null
}

/** Étiquette du menu : l'école ouverte reste visible. Absente pour qui n'a qu'une école. */
export function SchoolSwitcher({ onLeave }: { onLeave: () => void }) {
  const { user, school } = useAuth()
  const { data } = useTeacherSchoolsQuery()
  const grids = useOfflineGrids()
  const openSchool = useOpenSchool()
  const [isOpen, setIsOpen] = useState(false)

  if (user?.role !== 'TEACHER' || !school) return null
  const schools = data?.results ?? schoolsOnDevice(school, grids)
  const requests = data?.requests.length ?? 0
  if (schools.length < 2 && requests === 0) return null

  const choose = (next: AuthSchool) => {
    setIsOpen(false)
    onLeave()
    openSchool(next)
  }

  return (
    <div className="mr-3 mb-1 ml-10 shrink-0 rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
      <p className="text-xs text-[var(--color-text-muted)]">Vous travaillez à</p>
      <p className="font-cursive text-[15px] leading-7 break-words text-[var(--color-primary)]">
        {school.name}
      </p>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="text-action min-h-9 text-sm text-[var(--color-brand-navy)]"
      >
        Changer d’école
      </button>
      {isOpen && (
        <ul
          aria-label="Vos écoles"
          className="mt-1 max-h-56 overflow-y-auto border-t border-[var(--color-border)] pt-1"
        >
          {schools.map((option) => (
            <li key={option.id}>
              <SchoolOption
                school={option}
                isCurrent={option.id === school.id}
                pending={pendingText(grids, option.id)}
                onChoose={() => choose(option)}
              />
            </li>
          ))}
        </ul>
      )}
      {requests > 0 && (
        <p className="mt-1 flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-1 text-xs text-[var(--color-text-muted)]">
          {requests > 1 ? `${requests} demandes en attente` : 'Une demande en attente'}
          <Link
            to="/choose-school"
            onClick={onLeave}
            aria-label="Voir les demandes en attente"
            className="text-action flex min-h-9 items-center text-sm text-[var(--color-brand-navy)]"
          >
            Voir
          </Link>
        </p>
      )}
    </div>
  )
}

function SchoolOption({
  school,
  isCurrent,
  pending,
  onChoose,
}: {
  school: AuthSchool
  isCurrent: boolean
  pending: string | null
  onChoose: () => void
}) {
  const note = pending && <span className="block text-xs text-[#853300]">{pending}</span>
  if (isCurrent) {
    return (
      <p aria-current="true" className="flex justify-between gap-2 py-1.5 text-sm">
        <span className="min-w-0 break-words">
          <strong className="text-[var(--color-brand-navy)]">{school.name}</strong>
          <span className="block text-xs text-[var(--color-text-muted)]">École ouverte</span>
          {note}
        </span>
        <span aria-hidden="true" className="font-bold text-[var(--color-brand-navy)]">
          ✓
        </span>
      </p>
    )
  }
  return (
    <button
      type="button"
      onClick={onChoose}
      className="min-h-11 w-full py-1.5 text-left text-sm break-words hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
    >
      {school.name}
      {note}
    </button>
  )
}
