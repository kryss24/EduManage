import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SchoolDto, SchoolPlan } from '../../api/types/schoolsUsers'
import { useAuth } from '../../auth'
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ExcelImportModal,
  PaginationBar,
  runBatchImport,
} from '../../components/ui'
import { parseSchoolImportRow, SCHOOLS_EXCEL_TEMPLATE } from './excelTemplate'
import { useSchoolMutations, useSchoolsQuery } from './hooks'
import { useSchoolForm } from './useSchoolForm'
import { SchoolsFilters } from './SchoolsFilters'
import { SchoolsTable } from './SchoolsTable'
import { SchoolFormModal } from './SchoolFormModal'
import { ToggleSchoolModal } from './ToggleSchoolModal'

const PAGE_SIZE = 10

export function SchoolsPage() {
  const { school: selectedSchool, setSelectedSchool } = useAuth()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'true' | 'false'>('all')
  const [planFilter, setPlanFilter] = useState<'' | SchoolPlan>('')
  const [page, setPage] = useState(1)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [confirmToggleTarget, setConfirmToggleTarget] = useState<SchoolDto | null>(null)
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
  const form = useSchoolForm({
    updateSchool,
    selectedSchool,
    setSelectedSchool,
    setFeedback,
    createSchool,
  })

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
          <Button type="button" onClick={form.openCreateModal}>
            Ajouter une école
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <SchoolsFilters
        search={search}
        setSearch={setSearch}
        setPage={setPage}
        planFilter={planFilter}
        setPlanFilter={setPlanFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        totalCount={totalCount}
      />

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
            <Button type="button" onClick={form.openCreateModal}>
              Ajouter une école
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <SchoolsTable
            schools={schools}
            selectedSchool={selectedSchool}
            setSelectedSchool={setSelectedSchool}
            form={form}
            setToggleError={setToggleError}
            setConfirmToggleTarget={setConfirmToggleTarget}
          />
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

      <SchoolFormModal form={form} saving={saving} />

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

      <ToggleSchoolModal
        confirmToggleTarget={confirmToggleTarget}
        setConfirmToggleTarget={setConfirmToggleTarget}
        toggling={toggling}
        handleConfirmToggle={handleConfirmToggle}
        toggleError={toggleError}
      />
    </div>
  )
}
