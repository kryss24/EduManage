import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { PostSummaryDto } from '../../api/types/spaces'
import { useAuth } from '../../auth/AuthContext'
import type { Post } from '../../types/auth'
import type { OfflineGrid } from '../offline/db'
import { useOfflineGrids } from '../offline/useOfflineGrids'
import { pendingText } from '../teacherSchools/pendingText'
import { CHOOSE_POST_PATH, useOpenSpaceMutation, useSpacesQuery } from './hooks'
import { POST_LABELS } from './posts'

/** Ce qui attend dans un poste d'enseignant : d'abord les notes gardées sur l'appareil. */
function waitingText(post: Post & Partial<PostSummaryDto>, grids: OfflineGrid[]) {
  if (post.role !== 'TEACHER') return null
  const count = post.grades_to_enter ?? 0
  const toEnter = count > 0 ? `${count} note${count > 1 ? 's' : ''} à saisir` : null
  return pendingText(grids, post.school.id) ?? toEnter
}

/** Étiquette du menu : le poste ouvert reste visible. Absente pour qui n'a rien à choisir. */
export function PostSwitcher({ onLeave }: { onLeave: () => void }) {
  const { school, openedSpace, posts: accountPosts } = useAuth()
  const { data } = useSpacesQuery()
  const grids = useOfflineGrids()
  const open = useOpenSpaceMutation()
  const [isOpen, setIsOpen] = useState(false)

  if (!openedSpace || openedSpace === 'PARENT' || !school) return null
  // Sans réseau, les postes connus à la connexion restent affichés
  const posts: (Post & Partial<PostSummaryDto>)[] = data?.posts ?? accountPosts
  const requests = data?.requests.length ?? 0

  const choose = ({ role, school: next }: Post) =>
    open.mutate(
      { space: role, school: next },
      {
        onSuccess: () => {
          setIsOpen(false)
          onLeave()
        },
      },
    )

  return (
    <div className="mr-3 mb-1 ml-10 shrink-0">
      <div className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
        <p className="text-xs text-[var(--color-text-muted)]">Votre poste</p>
        <p className="font-cursive text-[17px] leading-8 text-[var(--color-brand-navy)]">
          {POST_LABELS[openedSpace]}
        </p>
        <p className="text-sm break-words">{school.name}</p>
        {posts.length > 1 && (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
            className="text-action min-h-9 text-sm text-[var(--color-primary)]"
          >
            Changer de poste
          </button>
        )}
        {requests > 0 && (
          <p className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
            {requests > 1 ? `${requests} demandes en attente` : 'Une demande en attente'}
            <Link
              to={CHOOSE_POST_PATH}
              onClick={onLeave}
              aria-label="Voir les demandes en attente"
              className="text-action flex min-h-9 items-center text-sm text-[var(--color-brand-navy)]"
            >
              Voir
            </Link>
          </p>
        )}
      </div>
      {isOpen && posts.length > 1 && (
        <ul
          aria-label="Vos postes"
          className="mt-2 max-h-56 divide-y divide-[#c3cfe2] overflow-y-auto rounded border border-[#a9b8cf] bg-[#eff4ff] px-3"
        >
          {posts.map((post) => (
            <li key={`${post.role}:${post.school.id}`}>
              <PostOption
                post={post}
                isCurrent={post.role === openedSpace && post.school.id === school.id}
                isBusy={open.isPending}
                waiting={waitingText(post, grids)}
                onChoose={() => choose(post)}
              />
            </li>
          ))}
        </ul>
      )}
      {open.isError && (
        <p role="alert" className="mt-1 text-xs text-[var(--color-danger)]">
          Ce poste n’a pas pu s’ouvrir. {getHumanErrorMessage(open.error)}
        </p>
      )}
    </div>
  )
}

function PostOption({
  post,
  isCurrent,
  isBusy,
  waiting,
  onChoose,
}: {
  post: Post
  isCurrent: boolean
  isBusy: boolean
  waiting: string | null
  onChoose: () => void
}) {
  const name = `${POST_LABELS[post.role]}, ${post.school.name}`
  const note = waiting && <span className="block text-xs text-[#853300]">{waiting}</span>
  if (isCurrent) {
    return (
      <p aria-current="true" className="flex justify-between gap-2 py-2.5 text-sm">
        <span className="min-w-0 break-words">
          <strong className="text-[var(--color-brand-navy)]">
            <span aria-hidden="true">✓ </span>
            {name}
          </strong>
          {note}
        </span>
        <span className="shrink-0 text-xs leading-5 text-[var(--color-text-muted)]">Ouvert</span>
      </p>
    )
  }
  return (
    <button
      type="button"
      disabled={isBusy}
      onClick={onChoose}
      className="min-h-11 w-full py-2.5 text-left text-sm break-words hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
    >
      {name}
      {note}
    </button>
  )
}
