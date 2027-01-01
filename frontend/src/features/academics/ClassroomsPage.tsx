import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto } from '../../api/generated/schema'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Button, EmptyState, ExcelImportModal, runBatchImport } from '../../components/ui'
import { useAcademicContext } from './academicContextStore'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import { buildClassroomsExcelTemplate, parseClassroomImportRow } from './excelTemplate'
import { useClassroomMutations, useClassroomsQuery, useLevelsQuery, useYearsQuery } from './hooks'
import { useNotebookColor } from './useNotebookColor'
import { useClassroomForm } from './useClassroomForm'
import { ClassroomsHeader } from './ClassroomsHeader'
import { ClassroomsFilters } from './ClassroomsFilters'
import { ClassroomCard } from './ClassroomCard'
import { ClassroomFormModal } from './ClassroomFormModal'
import { DeleteClassroomModal } from './DeleteClassroomModal'

export function ClassroomsPage() {
  const { user, permissions, effectiveSchoolId } = useAuth()
  const { activeYear } = useAcademicContext()
  const canManage = hasFeatureAccess(permissions, 'classrooms', 'E')

  const [search, setSearch] = useState('')
  // Sans choix : l'année en cours, et non les classes de toutes les années mélangées
  const [chosenYear, setYearFilter] = useState<string | null>(null)
  const yearFilter = chosenYear ?? activeYear?.id ?? ''
  const [levelFilter, setLevelFilter] = useState('')
  const [page, setPage] = useState(1)
  const settings = useSchoolSettingsQuery().data

  const [deleteTarget, setDeleteTarget] = useState<ClassroomDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const yearsQuery = useYearsQuery({ page_size: 50, ordering: '-start_date' })
  const getNotebookColor = useNotebookColor()
  const levelsQuery = useLevelsQuery({ page_size: 50, ordering: 'order' })
  const classroomsQuery = useClassroomsQuery({
    page,
    page_size: 12,
    search: search.trim() || undefined,
    academic_year: yearFilter || undefined,
    level: levelFilter || undefined,
    ordering: 'level__order',
  })

  const { createClassroom, updateClassroom, deleteClassroom } = useClassroomMutations()
  const years = yearsQuery.data?.results ?? []
  const levels = levelsQuery.data?.results ?? []
  const form = useClassroomForm({
    levels,
    settings,
    activeYear,
    years,
    updateClassroom,
    createClassroom,
  })

  if (user?.role === 'SUPER_ADMIN' && !effectiveSchoolId) {
    return (
      <Alert variant="info" title="Sélection d'école requise">
        Sélectionnez une école dans la barre supérieure pour afficher et gérer ses classes.
      </Alert>
    )
  }

  const classrooms = classroomsQuery.data?.results ?? []
  const totalCount = classroomsQuery.data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / 12))

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    try {
      await deleteClassroom.mutateAsync(deleteTarget.id)
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <ClassroomsHeader canManage={canManage} setImportOpen={setImportOpen} form={form} />

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <ClassroomsFilters
        search={search}
        setSearch={setSearch}
        setPage={setPage}
        yearFilter={yearFilter}
        setYearFilter={setYearFilter}
        years={years}
        levelFilter={levelFilter}
        setLevelFilter={setLevelFilter}
        levels={levels}
      />

      {classroomsQuery.isError && (
        <Alert variant="danger">{getHumanErrorMessage(classroomsQuery.error)}</Alert>
      )}

      {classroomsQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des classes...
        </p>
      ) : classrooms.length === 0 ? (
        <EmptyState
          title="Aucune classe trouvée"
          description="Modifiez vos filtres ou ajoutez une nouvelle classe pour cette année scolaire."
          action={
            canManage ? (
              <Button onClick={form.openCreateModal}>Ajouter une classe</Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {classrooms.map((classroom) => (
              <ClassroomCard
                key={classroom.id}
                classroom={classroom}
                getNotebookColor={getNotebookColor}
                canManage={canManage}
                form={form}
                setDeleteError={setDeleteError}
                setDeleteTarget={setDeleteTarget}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Précédent
              </Button>
              <span className="text-xs text-[var(--color-text-muted)]">
                Page {page} sur {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Suivant
              </Button>
            </div>
          )}
        </>
      )}

      <ClassroomFormModal
        form={form}
        levels={levels}
        years={years}
        createClassroom={createClassroom}
        updateClassroom={updateClassroom}
      />

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des classes (Excel)"
        description="Téléchargez le modèle Excel adapté aux niveaux et années de l'école pour créer vos classes en masse."
        template={buildClassroomsExcelTemplate(levels, years, activeYear)}
        parseRow={(values, rowNumber) =>
          parseClassroomImportRow(values, rowNumber, levels, years, activeYear)
        }
        importRows={(rows) =>
          runBatchImport(rows, (payload) => createClassroom.mutateAsync(payload))
        }
        onCompleted={(count) =>
          setFeedback(`${count} classe${count > 1 ? 's importées' : ' importée'} avec succès.`)
        }
      />

      <DeleteClassroomModal
        deleteTarget={deleteTarget}
        setDeleteTarget={setDeleteTarget}
        deleteClassroom={deleteClassroom}
        handleConfirmDelete={handleConfirmDelete}
        deleteError={deleteError}
      />
    </div>
  )
}
