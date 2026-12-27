import { useRef, useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { ManageableUserRole, SchoolUserDto } from '../../api/types/schoolsUsers'
import { Alert, Button, Modal } from '../../components/ui'
import { SCHOOL_ROLE_LABELS } from '../spaces/posts'
import { RowAction } from './RowAction'
import type { useUserMutations } from './useUserMutations'

const LOSSES: Record<ManageableUserRole, string> = {
  SCHOOL_ADMIN: 'Ne dirige plus votre école dans l’application.',
  TEACHER: 'Ne saisit plus de notes. Ses classes restent à réattribuer.',
  CASHIER: 'N’encaisse plus et ne voit plus la finance.',
  PARENT: 'Ne suit plus ses enfants dans votre école.',
}

const CONFIRM_LABELS: Record<ManageableUserRole, string> = {
  SCHOOL_ADMIN: 'Désactiver la direction',
  TEACHER: 'Désactiver l’enseignant',
  CASHIER: 'Désactiver la caisse',
  PARENT: 'Désactiver le parent',
}

const focusOnMount = (node: HTMLElement | null) => node?.focus()

interface ConfirmBoxProps {
  question: string
  label: string
  isLoading: boolean
  onConfirm: () => void
  onCancel: () => void
}

function ConfirmBox({ question, label, isLoading, onConfirm, onCancel }: ConfirmBoxProps) {
  return (
    <div
      ref={focusOnMount}
      role="group"
      aria-label={question}
      tabIndex={-1}
      className="mt-3 rounded-lg border border-[var(--color-ruling)] bg-[var(--color-bg)] p-4 focus:outline-none"
    >
      <p>{question}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="danger" isLoading={isLoading} onClick={onConfirm}>
          {label}
        </Button>
        <Button variant="secondary" disabled={isLoading} onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </div>
  )
}

interface UserAccessModalProps {
  target: SchoolUserDto
  canCloseAccount: boolean
  /** Le rôle Direction : réservé au super administrateur. */
  canChangeDirection: boolean
  mutations: ReturnType<typeof useUserMutations>
  onClose: () => void
}

/** Les rôles donnés par cette école, à couper ou à rouvrir un par un. */
export function UserAccessModal({
  target,
  canCloseAccount,
  canChangeDirection,
  mutations,
  onClose,
}: UserAccessModalProps) {
  const [member, setMember] = useState(target)
  const [asked, setAsked] = useState<ManageableUserRole | 'ACCOUNT' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  const { roleMutation, activateMutation, deactivateMutation } = mutations
  const isLoading =
    roleMutation.isPending || activateMutation.isPending || deactivateMutation.isPending
  const roles = member.roles ?? [member.role]
  const closed = member.closed_roles ?? []
  const openCount = roles.length - closed.length

  // Le bouton qui avait le focus disparaît : il reste dans la fenêtre
  const settle = () => {
    setAsked(null)
    bodyRef.current?.focus()
  }
  const run = async (change: Promise<SchoolUserDto>, message: string) => {
    setError(null)
    setDone(null)
    try {
      setMember(await change)
      setDone(message)
    } catch (err) {
      setError(getHumanErrorMessage(err))
    }
    settle()
  }
  const changeRole = (role: ManageableUserRole, active: boolean) =>
    run(
      roleMutation.mutateAsync({ id: member.id, role, active }),
      `Rôle ${SCHOOL_ROLE_LABELS[role]} ${active ? 'rouvert' : 'désactivé'}.`,
    )

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={`Accès de ${member.first_name} ${member.last_name}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Fermer
        </Button>
      }
    >
      <div ref={bodyRef} tabIndex={-1} className="text-sm focus:outline-none">
        <p className="text-[var(--color-text-muted)]">
          Retirez un rôle sans toucher aux autres. Vous pourrez le rouvrir.
        </p>
        <div aria-live="polite" className="mt-3 empty:hidden">
          {error && <Alert variant="danger">{error}</Alert>}
          {done && <Alert variant="success">{done}</Alert>}
        </div>

        <ul
          aria-label="Rôles dans votre école"
          className="mt-4 divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]"
        >
          {roles.map((role) => {
            const label = SCHOOL_ROLE_LABELS[role]
            const isClosed = closed.includes(role)
            const isLocked = role === 'SCHOOL_ADMIN' && !canChangeDirection
            return (
              <li key={role} className="py-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold">{label}</p>
                    <p className="text-[var(--color-text-muted)]">
                      {isLocked
                        ? 'Seul le super administrateur peut retirer ce rôle.'
                        : isClosed
                          ? 'Désactivé. Ce qui a été enregistré est gardé.'
                          : LOSSES[role]}
                    </p>
                  </div>
                  {!isLocked && asked !== role && (
                    <RowAction
                      danger={!isClosed}
                      disabled={isLoading}
                      aria-label={`${isClosed ? 'Rouvrir' : 'Désactiver'} : ${label}`}
                      onClick={() => (isClosed ? void changeRole(role, true) : setAsked(role))}
                    >
                      {isClosed ? 'Rouvrir' : 'Désactiver'}
                    </RowAction>
                  )}
                </div>
                {asked === role && (
                  <ConfirmBox
                    question={
                      openCount > 1
                        ? `Désactiver seulement le rôle ${label} ? Ses autres accès restent ouverts.`
                        : `Désactiver le rôle ${label} ? C’est son dernier accès à votre école.`
                    }
                    label={CONFIRM_LABELS[role]}
                    isLoading={isLoading}
                    onConfirm={() => void changeRole(role, false)}
                    onCancel={settle}
                  />
                )}
              </li>
            )
          })}
        </ul>

        {canCloseAccount && (
          <div className="mt-3">
            {asked === 'ACCOUNT' ? (
              <ConfirmBox
                question="Désactiver tout le compte dans votre école ? Tous ses rôles seront coupés."
                label="Tout désactiver"
                isLoading={isLoading}
                onConfirm={() =>
                  void run(deactivateMutation.mutateAsync(member.id), 'Compte désactivé.')
                }
                onCancel={settle}
              />
            ) : openCount > 0 ? (
              <>
                <RowAction danger disabled={isLoading} onClick={() => setAsked('ACCOUNT')}>
                  Désactiver tout le compte dans votre école
                </RowAction>
                <p className="text-[var(--color-text-muted)]">Coupe tous ses rôles d’un coup.</p>
              </>
            ) : (
              <RowAction
                disabled={isLoading}
                onClick={() => void run(activateMutation.mutateAsync(member.id), 'Compte rouvert.')}
              >
                Rouvrir tout le compte dans votre école
              </RowAction>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
