import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { queryKeys } from '../../api/queryKeys'
import * as usersApi from '../../api/resources/users'
import type { ManageableUserRole, SchoolUserDto } from '../../api/types/schoolsUsers'
import { useAuth } from '../../auth'
import {
  Alert,
  Button,
  EmptyState,
  ExcelImportModal,
  PaginationBar,
  runBatchImport,
} from '../../components/ui'
import { buildUsersExcelTemplate, parseUserImportRow } from './excelTemplates'
import { useUserMutations } from './useUserMutations'
import { useUserForm } from './useUserForm'
import { UsersFilters } from './UsersFilters'
import { UsersTable } from './UsersTable'
import { UserFormModal } from './UserFormModal'
import { ToggleUserModal } from './ToggleUserModal'
import { UserAccessModal } from './UserAccessModal'

const PAGE_SIZE = 10

export function UsersSection() {
  const { user: currentUser, effectiveSchoolId } = useAuth()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'' | ManageableUserRole>('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'true' | 'false'>('all')
  const [page, setPage] = useState(1)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const [accessTarget, setAccessTarget] = useState<SchoolUserDto | null>(null)
  const [toggleTarget, setToggleTarget] = useState<SchoolUserDto | null>(null)
  const [toggleError, setToggleError] = useState<string | null>(null)

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN'
  const creatableRoles: ManageableUserRole[] = isSuperAdmin
    ? ['SCHOOL_ADMIN', 'TEACHER', 'PARENT', 'CASHIER']
    : ['TEACHER', 'PARENT', 'CASHIER']

  const listParams: usersApi.ListUsersParams = {
    page,
    page_size: PAGE_SIZE,
    search: search.trim() || undefined,
    role: roleFilter || undefined,
    is_active: statusFilter === 'all' ? undefined : statusFilter === 'true',
  }

  const usersQuery = useQuery({
    queryKey: queryKeys.users.all(effectiveSchoolId, { ...listParams }),
    queryFn: () => usersApi.listUsers(listParams),
    enabled: Boolean(effectiveSchoolId),
  })
  const mutations = useUserMutations({ queryClient, effectiveSchoolId })
  const { updateMutation, createMutation, deactivateMutation, activateMutation } = mutations
  const { resetPwdMutation } = mutations

  const users = usersQuery.data?.results ?? []
  const totalCount = usersQuery.data?.count ?? 0
  const form = useUserForm({ updateMutation, setFeedback, createMutation })

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return
    setToggleError(null)
    try {
      if (toggleTarget.is_active) {
        await deactivateMutation.mutateAsync(toggleTarget.id)
        setFeedback(
          `Le compte de ${toggleTarget.first_name} ${toggleTarget.last_name} a été désactivé.`,
        )
      } else {
        await activateMutation.mutateAsync(toggleTarget.id)
        setFeedback(
          `Le compte de ${toggleTarget.first_name} ${toggleTarget.last_name} a été réactivé.`,
        )
      }
      setToggleTarget(null)
    } catch (err) {
      setToggleError(getHumanErrorMessage(err))
    }
  }

  const handleResetPassword = async (target: SchoolUserDto) => {
    setActionError(null)
    try {
      await resetPwdMutation.mutateAsync(target.id)
      setFeedback(`Lien envoyé à ${target.email} pour réinitialiser le mot de passe.`)
    } catch (err) {
      setActionError(getHumanErrorMessage(err))
    }
  }

  const canManageTarget = (target: SchoolUserDto): boolean => {
    if (isSuperAdmin) return true
    return target.role !== 'SCHOOL_ADMIN'
  }

  const saving = createMutation.isPending || updateMutation.isPending
  const toggling = activateMutation.isPending || deactivateMutation.isPending

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">
            Utilisateurs de l’école
          </h2>
          <p className="text-sm text-[var(--color-text-muted)]">
            Les nouveaux utilisateurs reçoivent un lien d’invitation sécurisé par e-mail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
            Importer (Excel)
          </Button>
          <Button type="button" onClick={form.openCreate}>
            Ajouter un utilisateur
          </Button>
        </div>
      </div>
      <div className="space-y-4">
        {feedback && (
          <Alert variant="success" onClose={() => setFeedback(null)}>
            {feedback}
          </Alert>
        )}
        {actionError && (
          <Alert variant="danger" onClose={() => setActionError(null)}>
            {actionError}
          </Alert>
        )}

        <UsersFilters
          search={search}
          setSearch={setSearch}
          setPage={setPage}
          roleFilter={roleFilter}
          setRoleFilter={setRoleFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
        />

        {usersQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement des utilisateurs...
          </p>
        ) : usersQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(usersQuery.error)}</Alert>
        ) : users.length === 0 ? (
          <EmptyState
            title="Aucun utilisateur trouvé"
            description="Aucun compte ne correspond aux filtres sélectionnés."
          />
        ) : (
          <div>
            <UsersTable
              users={users}
              canManageTarget={canManageTarget}
              onManageAccess={setAccessTarget}
              resetPwdMutation={resetPwdMutation}
              handleResetPassword={handleResetPassword}
              form={form}
              currentUser={currentUser}
              setToggleError={setToggleError}
              setToggleTarget={setToggleTarget}
            />
            <PaginationBar
              page={page}
              pageSize={PAGE_SIZE}
              totalCount={totalCount}
              hasNext={Boolean(usersQuery.data?.next)}
              hasPrevious={Boolean(usersQuery.data?.previous)}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      <UserFormModal form={form} creatableRoles={creatableRoles} saving={saving} />

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des utilisateurs (Excel)"
        description="Créez plusieurs comptes d’accès à la fois ; chaque utilisateur recevra un lien d’invitation sécurisé."
        template={buildUsersExcelTemplate(isSuperAdmin)}
        parseRow={(values, rowNumber) => parseUserImportRow(values, rowNumber, isSuperAdmin)}
        importRows={(rows) =>
          runBatchImport(rows, (payload) => createMutation.mutateAsync(payload))
        }
        onCompleted={(count) =>
          setFeedback(`${count} compte${count > 1 ? 's créés' : ' créé'} et invitations envoyées.`)
        }
      />

      {accessTarget && (
        <UserAccessModal
          key={accessTarget.id}
          target={accessTarget}
          canCloseAccount={canManageTarget(accessTarget) && accessTarget.id !== currentUser?.id}
          canChangeDirection={isSuperAdmin}
          mutations={mutations}
          onClose={() => setAccessTarget(null)}
        />
      )}

      <ToggleUserModal
        toggleTarget={toggleTarget}
        setToggleTarget={setToggleTarget}
        toggling={toggling}
        handleConfirmToggle={handleConfirmToggle}
        toggleError={toggleError}
      />
    </div>
  )
}
