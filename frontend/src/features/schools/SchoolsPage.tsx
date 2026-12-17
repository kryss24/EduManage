import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { SchoolDto, SchoolPlan } from '../../api/types/schoolsUsers'
import { useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ExcelImportModal,
  Input,
  Modal,
  PaginationBar,
  runBatchImport,
} from '../../components/ui'
import { PLAN_LABELS } from '../../utils/formatters'
import { parseSchoolImportRow, SCHOOLS_EXCEL_TEMPLATE } from './excelTemplate'
import { useSchoolMutations, useSchoolsQuery } from './hooks'

const PAGE_SIZE = 10

export function SchoolsPage() {
  const { school: selectedSchool, setSelectedSchool } = useAuth()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'true' | 'false'>('all')
  const [planFilter, setPlanFilter] = useState<'' | SchoolPlan>('')
  const [page, setPage] = useState(1)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<SchoolDto | null>(null)
  const [confirmToggleTarget, setConfirmToggleTarget] = useState<SchoolDto | null>(null)

  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [plan, setPlan] = useState<SchoolPlan>('STANDARD')
  const [currency, setCurrency] = useState('XAF')
  const [timezone, setTimezone] = useState('Africa/Douala')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [toggleError, setToggleError] = useState<string | null>(null)

  const query = useSchoolsQuery({
    page,
    page_size: PAGE_SIZE,
    search: search.trim() || undefined,
    is_active: statusFilter === 'all' ? undefined : statusFilter === 'true',
    plan: planFilter || undefined,
  })

  const { createSchool, updateSchool, activateSchool, deactivateSchool } = useSchoolMutations()

  const schools = query.data?.results ?? []
  const totalCount = query.data?.count ?? 0

  const openCreateModal = () => {
    setEditing(null)
    setName('')
    setCity('')
    setPlan('STANDARD')
    setCurrency('XAF')
    setTimezone('Africa/Douala')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEditModal = (item: SchoolDto) => {
    setEditing(item)
    setName(item.name)
    setCity(item.city)
    setPlan(item.plan)
    setCurrency(item.currency)
    setTimezone(item.timezone)
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})
    try {
      const payload = {
        name: name.trim(),
        city: city.trim(),
        plan,
        currency: currency.trim().toUpperCase(),
        timezone: timezone.trim(),
      }
      if (editing) {
        const updated = await updateSchool.mutateAsync({ id: editing.id, payload })
        if (selectedSchool?.id === updated.id) {
          setSelectedSchool({
            id: updated.id,
            name: updated.name,
            currency: updated.currency,
            timezone: updated.timezone,
          })
        }
        setFeedback(`L'école « ${updated.name} » a été mise à jour.`)
      } else {
        const created = await createSchool.mutateAsync(payload)
        setFeedback(`L'école « ${created.name} » a été créée.`)
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  const handleConfirmToggle = async () => {
    if (!confirmToggleTarget) return
    setToggleError(null)
    try {
      if (confirmToggleTarget.is_active) {
        const updated = await deactivateSchool.mutateAsync(confirmToggleTarget.id)
        if (selectedSchool?.id === updated.id) {
          setSelectedSchool(null)
        }
        setFeedback(`L'école « ${updated.name} » a été désactivée.`)
      } else {
        const updated = await activateSchool.mutateAsync(confirmToggleTarget.id)
        setFeedback(`L'école « ${updated.name} » a été activée.`)
      }
      setConfirmToggleTarget(null)
    } catch (err) {
      setToggleError(getHumanErrorMessage(err))
    }
  }

  const saving = createSchool.isPending || updateSchool.isPending
  const toggling = activateSchool.isPending || deactivateSchool.isPending

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des écoles</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Administration des établissements clients de la plateforme EduManage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
            Importer (Excel)
          </Button>
          <Button type="button" onClick={openCreateModal}>
            Ajouter une école
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-52">
              <Input
                aria-label="Rechercher une école"
                placeholder="Rechercher par nom ou ville..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
              />
            </div>

            <select
              aria-label="Filtrer par offre"
              value={planFilter}
              onChange={(e) => {
                setPlanFilter(e.target.value as '' | SchoolPlan)
                setPage(1)
              }}
              className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Toutes les offres</option>
              <option value="STARTER">Starter</option>
              <option value="STANDARD">Standard</option>
              <option value="PREMIUM">Premium</option>
            </select>

            <select
              aria-label="Filtrer par statut"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'true' | 'false')
                setPage(1)
              }}
              className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="all">Tous les statuts</option>
              <option value="true">Actives</option>
              <option value="false">Désactivées</option>
            </select>

            <Badge variant="neutral">{totalCount} résultat{totalCount > 1 ? 's' : ''}</Badge>
          </div>
        </CardContent>
      </Card>

      {query.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des écoles...
        </p>
      ) : query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : schools.length === 0 ? (
        <EmptyState
          title="Aucune école trouvée"
          description="Ajustez vos filtres ou ajoutez un nouvel établissement."
          action={
            <Button type="button" onClick={openCreateModal}>
              Ajouter une école
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des écoles">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--color-surface-muted)] text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    École
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Ville
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Offre
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Devise / Fuseau
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Statut
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {schools.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--color-bg)]">
                    <th scope="row" className="px-4 py-3 font-medium text-[var(--color-text)]">
                      {item.name}
                    </th>
                    <td className="px-4 py-3 text-[var(--color-text-muted)]">{item.city}</td>
                    <td className="px-4 py-3">
                      <Badge variant="info">{PLAN_LABELS[item.plan]}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
                      {item.currency} · {item.timezone}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={item.is_active ? 'success' : 'neutral'}>
                        {item.is_active ? 'Active' : 'Désactivée'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {item.is_active && (
                          <Button
                            type="button"
                            size="sm"
                            variant={selectedSchool?.id === item.id ? 'primary' : 'ghost'}
                            onClick={() =>
                              setSelectedSchool({
                                id: item.id,
                                name: item.name,
                                currency: item.currency,
                                timezone: item.timezone,
                              })
                            }
                          >
                            {selectedSchool?.id === item.id ? 'Sélectionnée' : 'Sélectionner'}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          aria-label={`Modifier ${item.name}`}
                          onClick={() => openEditModal(item)}
                        >
                          Modifier
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={item.is_active ? 'danger' : 'primary'}
                          onClick={() => {
                            setToggleError(null)
                            setConfirmToggleTarget(item)
                          }}
                        >
                          {item.is_active ? 'Désactiver' : 'Activer'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={totalCount}
            hasNext={Boolean(query.data?.next)}
            hasPrevious={Boolean(query.data?.previous)}
            onPageChange={setPage}
          />
        </Card>
      )}

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Modifier ${editing.name}` : 'Ajouter une école'}
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError && <Alert variant="danger">{formError}</Alert>}

          <Input
            label="Nom de l'école"
            placeholder="Ex. École Les Palmiers"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            required
          />

          <Input
            label="Ville"
            placeholder="Ex. Douala"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            error={fieldErrors.city}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="school-plan"
                className="block text-sm font-medium text-[var(--color-text)] mb-1"
              >
                Offre
              </label>
              <select
                id="school-plan"
                value={plan}
                onChange={(e) => setPlan(e.target.value as SchoolPlan)}
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="STARTER">Starter</option>
                <option value="STANDARD">Standard</option>
                <option value="PREMIUM">Premium</option>
              </select>
            </div>

            <Input
              label="Devise"
              placeholder="XAF"
              maxLength={3}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              error={fieldErrors.currency}
              required
            />
          </div>

          <Input
            label="Fuseau horaire"
            placeholder="Africa/Douala"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            error={fieldErrors.timezone}
            required
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saving}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Modal>

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des écoles (Excel)"
        description="Téléchargez le modèle Excel, renseignez vos établissements puis importez-les en lot."
        template={SCHOOLS_EXCEL_TEMPLATE}
        parseRow={parseSchoolImportRow}
        importRows={(rows) => runBatchImport(rows, (payload) => createSchool.mutateAsync(payload))}
        onCompleted={(count) =>
          setFeedback(`${count} école${count > 1 ? 's importées' : ' importée'} avec succès.`)
        }
      />

      <Modal
        isOpen={Boolean(confirmToggleTarget)}
        onClose={() => setConfirmToggleTarget(null)}
        title={
          confirmToggleTarget?.is_active ? "Désactiver l'école" : "Activer l'école"
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirmToggleTarget(null)}
            >
              Annuler
            </Button>
            <Button
              type="button"
              variant={confirmToggleTarget?.is_active ? 'danger' : 'primary'}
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
          {confirmToggleTarget?.is_active ? (
            <p className="text-[var(--color-text-muted)]">
              Voulez-vous désactiver <strong>{confirmToggleTarget.name}</strong> ? Tous les comptes
              utilisateurs rattachés à cet établissement perdront immédiatement l’accès à leur espace.
            </p>
          ) : (
            <p className="text-[var(--color-text-muted)]">
              Voulez-vous réactiver <strong>{confirmToggleTarget?.name}</strong> ? Les comptes
              actifs de cet établissement pourront de nouveau se connecter.
            </p>
          )}
        </div>
      </Modal>
    </div>
  )
}
