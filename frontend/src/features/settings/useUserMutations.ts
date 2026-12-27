import { useMutation, type QueryClient } from '@tanstack/react-query'
import * as usersApi from '../../api/resources/users'
import type { ManageableUserRole } from '../../api/types/schoolsUsers'

interface UserMutationsParams {
  queryClient: QueryClient
  effectiveSchoolId: string | null
}

interface RoleChange {
  id: string
  role: ManageableUserRole
  active: boolean
}

/** Création, modification et activation des comptes. */
export function useUserMutations({ queryClient, effectiveSchoolId }: UserMutationsParams) {
  const invalidateUsers = () =>
    queryClient.invalidateQueries({
      queryKey: ['school', effectiveSchoolId ?? 'no-school', 'users'],
    })

  const createMutation = useMutation({
    mutationFn: usersApi.createUser,
    onSuccess: invalidateUsers,
  })
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: usersApi.ListUsersParams | Parameters<typeof usersApi.updateUser>[1]
    }) => usersApi.updateUser(id, payload as Parameters<typeof usersApi.updateUser>[1]),
    onSuccess: invalidateUsers,
  })
  const activateMutation = useMutation({
    mutationFn: usersApi.activateUser,
    onSuccess: invalidateUsers,
  })
  const deactivateMutation = useMutation({
    mutationFn: usersApi.deactivateUser,
    onSuccess: invalidateUsers,
  })
  const roleMutation = useMutation({
    mutationFn: ({ id, role, active }: RoleChange) => usersApi.setUserRoleActive(id, role, active),
    onSuccess: invalidateUsers,
  })
  const resetPwdMutation = useMutation({
    mutationFn: usersApi.resetUserPassword,
  })

  return {
    updateMutation,
    createMutation,
    deactivateMutation,
    activateMutation,
    roleMutation,
    resetPwdMutation,
  }
}
