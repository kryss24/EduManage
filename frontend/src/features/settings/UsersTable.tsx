import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { SchoolUserDto, MessageDetailResponse } from '../../api/types/schoolsUsers'
import { ROLE_LABELS } from '../../auth'
import { StatusText } from '../../components/ui'
import type { AuthUser } from '../../types/auth'
import { RowAction } from './RowAction'
import type { UserForm } from './useUserForm'

interface UsersTableProps {
  users: SchoolUserDto[]
  canManageTarget: (target: SchoolUserDto) => boolean
  resetPwdMutation: UseMutationResult<MessageDetailResponse, Error, string, unknown>
  handleResetPassword: (target: SchoolUserDto) => Promise<void>
  form: UserForm
  currentUser: AuthUser | null
  setToggleError: Dispatch<SetStateAction<string | null>>
  setToggleTarget: Dispatch<SetStateAction<SchoolUserDto | null>>
}

export function UsersTable({
  users,
  canManageTarget,
  resetPwdMutation,
  handleResetPassword,
  form,
  currentUser,
  setToggleError,
  setToggleTarget,
}: UsersTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des utilisateurs">
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">
              Nom
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Rôle
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              État
            </th>
            <th scope="col" className="py-2 pr-4 font-medium text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {users.map((item) => {
            const editable = canManageTarget(item)
            return (
              <tr key={item.id} className="hover:bg-[var(--color-bg)]">
                <th scope="row" className="py-3 pr-4">
                  <div className="font-medium text-[var(--color-text)]">
                    {item.first_name} {item.last_name}
                  </div>
                  <div className="text-xs font-normal text-[var(--color-text-muted)]">
                    {item.email}
                  </div>
                </th>
                <td className="py-3 pr-4">
                  {(item.roles ?? [item.role]).map((role) => ROLE_LABELS[role]).join(', ')}
                </td>
                <td className="py-3 pr-4">
                  <StatusText tone={item.is_active ? 'success' : 'neutral'}>
                    {item.is_active ? 'Actif' : 'Désactivé'}
                  </StatusText>
                </td>
                <td className="py-3 pr-4">
                  <div className="flex flex-wrap items-center justify-end gap-x-4">
                    <RowAction
                      disabled={!editable || resetPwdMutation.isPending}
                      onClick={() => void handleResetPassword(item)}
                    >
                      Réinitialiser mot de passe
                    </RowAction>
                    {editable && (
                      <>
                        <RowAction
                          aria-label={`Modifier ${item.first_name} ${item.last_name}`}
                          onClick={() => form.openEdit(item)}
                        >
                          Modifier
                        </RowAction>
                        {item.id !== currentUser?.id && (
                          <RowAction
                            danger={item.is_active}
                            onClick={() => {
                              setToggleError(null)
                              setToggleTarget(item)
                            }}
                          >
                            {item.is_active ? 'Désactiver' : 'Activer'}
                          </RowAction>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
