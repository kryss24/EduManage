import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { queryKeys } from '../../api/queryKeys'
import * as usersApi from '../../api/resources/users'
import type { ManageableUserRole, SchoolUserDto } from '../../api/types/schoolsUsers'
import { ROLE_LABELS, useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ExcelImportModal,
  Input,
  Modal,
  PaginationBar,
  runBatchImport,
} from '../../components/ui'
import { buildUsersExcelTemplate, parseUserImportRow } from './excelTemplates'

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

  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<SchoolUserDto | null>(null)
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<ManageableUserRole>('TEACHER')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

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

  const invalidateUsers = () =>
    queryClient.invalidateQueries({
      queryKey: ['school', effectiveSchoolId ?? 'no-school', 'users'],
    })

  const createMutation = useMutation({
    mutationFn: usersApi.createUser,
    onSuccess: invalidateUsers,
  })
  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: usersApi.ListUsersParams | Parameters<typeof usersApi.updateUser>[1] }) =>
      usersApi.updateUser(id, payload as Parameters<typeof usersApi.updateUser>[1]),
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
  const resetPwdMutation = useMutation({
    mutationFn: usersApi.resetUserPassword,
  })

  const users = usersQuery.data?.results ?? []
  const totalCount = usersQuery.data?.count ?? 0

  const openCreate = () => {
    setEditing(null)
    setEmail('')
    setFirstName('')
    setLastName('')
    setPhone('')
    setRole('TEACHER')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEdit = (target: SchoolUserDto) => {
    setEditing(target)
    setEmail(target.email)
    setFirstName(target.first_name)
    setLastName(target.last_name)
    setPhone(target.phone ?? '')
    setRole(target.role)
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})
    try {
      if (editing) {
        const updated = await updateMutation.mutateAsync({
          id: editing.id,
          payload: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            phone: phone.trim(),
            role,
          },
        })
        setFeedback(`Le compte de ${updated.first_name} ${updated.last_name} a été mis à jour.`)
      } else {
        const created = await createMutation.mutateAsync({
          email: email.trim(),
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          phone: phone.trim() || undefined,
          role,
        })
        setFeedback(
          `Compte créé pour ${created.first_name} ${created.last_name}. Un lien d'invitation a été envoyé par e-mail.`,
        )
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return
    setToggleError(null)
    try {
      if (toggleTarget.is_active) {
        await deactivateMutation.mutateAsync(toggleTarget.id)
        setFeedback(`Le compte de ${toggleTarget.first_name} ${toggleTarget.last_name} a été désactivé.`)
      } else {
        await activateMutation.mutateAsync(toggleTarget.id)
        setFeedback(`Le compte de ${toggleTarget.first_name} ${toggleTarget.last_name} a été réactivé.`)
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
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Utilisateurs de l’école</CardTitle>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Les nouveaux utilisateurs reçoivent un lien d’invitation sécurisé par e-mail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
            Importer (Excel)
          </Button>
          <Button type="button" onClick={openCreate}>
            Ajouter un utilisateur
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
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

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-48">
            <Input
              aria-label="Rechercher un utilisateur"
              placeholder="Nom, prénom ou e-mail..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <select
            aria-label="Filtrer par rôle"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as '' | ManageableUserRole)
              setPage(1)
            }}
            className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Tous les rôles</option>
            <option value="SCHOOL_ADMIN">{ROLE_LABELS.SCHOOL_ADMIN}</option>
            <option value="TEACHER">{ROLE_LABELS.TEACHER}</option>
            <option value="CASHIER">{ROLE_LABELS.CASHIER}</option>
            <option value="PARENT">{ROLE_LABELS.PARENT}</option>
          </select>

          <select
            aria-label="Filtrer par état du compte"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'true' | 'false')
              setPage(1)
            }}
            className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="all">Tous les états</option>
            <option value="true">Actifs</option>
            <option value="false">Désactivés</option>
          </select>
        </div>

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
          <div className="border border-[var(--color-border)] rounded-xl overflow-hidden">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des utilisateurs">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--color-surface-muted)] text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Nom
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Rôle
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      État
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {users.map((item) => {
                    const editable = canManageTarget(item)
                    return (
                      <tr key={item.id} className="hover:bg-[var(--color-bg)]">
                        <th scope="row" className="px-4 py-3">
                          <div className="font-medium text-[var(--color-text)]">
                            {item.first_name} {item.last_name}
                          </div>
                          <div className="text-xs font-normal text-[var(--color-text-muted)]">
                            {item.email}
                          </div>
                        </th>
                        <td className="px-4 py-3">
                          <Badge variant="info">{ROLE_LABELS[item.role]}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={item.is_active ? 'success' : 'neutral'}>
                            {item.is_active ? 'Actif' : 'Désactivé'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={!editable || resetPwdMutation.isPending}
                              onClick={() => void handleResetPassword(item)}
                            >
                              Réinitialiser mot de passe
                            </Button>
                            {editable && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  aria-label={`Modifier ${item.first_name} ${item.last_name}`}
                                  onClick={() => openEdit(item)}
                                >
                                  Modifier
                                </Button>
                                {item.id !== currentUser?.id && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={item.is_active ? 'danger' : 'primary'}
                                    onClick={() => {
                                      setToggleError(null)
                                      setToggleTarget(item)
                                    }}
                                  >
                                    {item.is_active ? 'Désactiver' : 'Activer'}
                                  </Button>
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
      </CardContent>

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Modifier ${editing.first_name} ${editing.last_name}` : 'Ajouter un utilisateur'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <Alert variant="danger">{formError}</Alert>}

          {!editing && (
            <Alert variant="info">
              Aucun mot de passe n’est défini ici : un lien d’invitation sera envoyé à cette adresse e-mail.
            </Alert>
          )}

          <Input
            label="Adresse e-mail"
            type="email"
            placeholder="nom@ecole-demo.test"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            disabled={Boolean(editing)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Prénom"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              error={fieldErrors.first_name}
              required
            />
            <Input
              label="Nom"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              error={fieldErrors.last_name}
              required
            />
          </div>

          <Input
            label="Téléphone"
            placeholder="+237 670000000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={fieldErrors.phone}
          />

          <div>
            <label
              htmlFor="user-role-select"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Rôle
            </label>
            <select
              id="user-role-select"
              value={role}
              onChange={(e) => setRole(e.target.value as ManageableUserRole)}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {creatableRoles.map((optionRole) => (
                <option key={optionRole} value={optionRole}>
                  {ROLE_LABELS[optionRole]}
                </option>
              ))}
            </select>
            {fieldErrors.role && (
              <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.role}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saving}>
              {editing ? 'Enregistrer' : "Créer et envoyer l'invitation"}
            </Button>
          </div>
        </form>
      </Modal>

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des utilisateurs (Excel)"
        description="Créez plusieurs comptes d’accès à la fois ; chaque utilisateur recevra un lien d’invitation sécurisé."
        template={buildUsersExcelTemplate(isSuperAdmin)}
        parseRow={(values, rowNumber) => parseUserImportRow(values, rowNumber, isSuperAdmin)}
        importRows={(rows) => runBatchImport(rows, (payload) => createMutation.mutateAsync(payload))}
        onCompleted={(count) =>
          setFeedback(
            `${count} compte${count > 1 ? 's créés' : ' créé'} et invitations envoyées.`,
          )
        }
      />

      <Modal
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        title={toggleTarget?.is_active ? "Désactiver l'utilisateur" : "Activer l'utilisateur"}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setToggleTarget(null)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant={toggleTarget?.is_active ? 'danger' : 'primary'}
              isLoading={toggling}
              onClick={handleConfirmToggle}
            >
              Confirmer
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          {toggleError && <Alert variant="danger">{toggleError}</Alert>}
          <p className="text-[var(--color-text-muted)]">
            {toggleTarget?.is_active
              ? `Voulez-vous désactiver le compte de ${toggleTarget.first_name} ${toggleTarget.last_name} ?`
              : `Voulez-vous réactiver le compte de ${toggleTarget?.first_name} ${toggleTarget?.last_name} ?`}
          </p>
        </div>
      </Modal>
    </Card>
  )
}
