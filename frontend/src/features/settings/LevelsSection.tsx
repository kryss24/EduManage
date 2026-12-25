import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { LevelDto } from '../../api/generated/schema'
import { Alert, Button, ExcelImportModal, Modal, runBatchImport } from '../../components/ui'
import { useLevelMutations, useLevelsQuery } from '../academics/hooks'
import { LEVELS_EXCEL_TEMPLATE, parseLevelImportRow } from './excelTemplates'
import { useLevelForm } from './useLevelForm'
import { LevelsTable } from './LevelsTable'
import { LevelFormModal } from './LevelFormModal'

export function LevelsSection() {
  const levelsQuery = useLevelsQuery({ page_size: 50, ordering: 'order' })
  const { createLevel, updateLevel, deleteLevel } = useLevelMutations()

  const [deleteTarget, setDeleteTarget] = useState<LevelDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const levels = levelsQuery.data?.results ?? []
  const form = useLevelForm({ updateLevel, createLevel })

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    try {
      await deleteLevel.mutateAsync(deleteTarget.id)
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(getHumanErrorMessage(err))
    }
  }

  return (
    <section aria-label="Niveaux scolaires">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">
              Niveaux scolaires
            </h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Ordre de progression des niveaux (ex. CP1 à CM2).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}>
              Importer (Excel)
            </Button>
            <Button size="sm" onClick={form.openCreate}>
              Ajouter un niveau
            </Button>
          </div>
        </div>
        <div>
          {feedback && (
            <Alert variant="success" className="mb-3" onClose={() => setFeedback(null)}>
              {feedback}
            </Alert>
          )}
          {levelsQuery.isError && (
            <Alert variant="danger" className="mb-3">
              {getHumanErrorMessage(levelsQuery.error)}
            </Alert>
          )}
          {levelsQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]">Chargement...</p>
          ) : levels.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Aucun niveau configuré.</p>
          ) : (
            <LevelsTable
              levels={levels}
              form={form}
              setDeleteError={setDeleteError}
              setDeleteTarget={setDeleteTarget}
            />
          )}
        </div>

        <LevelFormModal form={form} createLevel={createLevel} updateLevel={updateLevel} />

        <ExcelImportModal
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          title="Importer des niveaux scolaires (Excel)"
          description="Ajoutez plusieurs niveaux scolaires en une opération via le modèle Excel."
          template={LEVELS_EXCEL_TEMPLATE}
          parseRow={parseLevelImportRow}
          importRows={(rows) => runBatchImport(rows, (payload) => createLevel.mutateAsync(payload))}
          onCompleted={(count) =>
            setFeedback(`${count} niveau${count > 1 ? 'x importés' : ' importé'} avec succès.`)
          }
        />

        <Modal
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Supprimer le niveau"
          footer={
            <>
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                Annuler
              </Button>
              <Button
                variant="danger"
                isLoading={deleteLevel.isPending}
                onClick={() => void handleDelete()}
              >
                Confirmer
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            {deleteError && <Alert variant="danger">{deleteError}</Alert>}
            <p className="text-sm text-[var(--color-text)]">
              Voulez-vous vraiment supprimer le niveau <strong>{deleteTarget?.name}</strong> ?
            </p>
          </div>
        </Modal>
      </div>
    </section>
  )
}
