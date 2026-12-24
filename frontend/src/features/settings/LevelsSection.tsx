import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { LevelDto } from '../../api/generated/schema'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ExcelImportModal,
  Input,
  Modal,
  runBatchImport,
} from '../../components/ui'
import { useLevelMutations, useLevelsQuery } from '../academics/hooks'
import { LEVELS_EXCEL_TEMPLATE, parseLevelImportRow } from './excelTemplates'

export function LevelsSection() {
  const levelsQuery = useLevelsQuery({ page_size: 50, ordering: 'order' })
  const { createLevel, updateLevel, deleteLevel } = useLevelMutations()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<LevelDto | null>(null)
  const [name, setName] = useState('')
  const [order, setOrder] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [deleteTarget, setDeleteTarget] = useState<LevelDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const levels = levelsQuery.data?.results ?? []

  const openCreate = () => {
    setEditing(null)
    setName('')
    setOrder('')
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  const openEdit = (level: LevelDto) => {
    setEditing(level)
    setName(level.name)
    setOrder(String(level.order))
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})
    const parsedOrder = order.trim() ? Number(order) : undefined
    try {
      if (editing) {
        await updateLevel.mutateAsync({
          id: editing.id,
          payload: { name: name.trim(), order: parsedOrder },
        })
      } else {
        await createLevel.mutateAsync({
          name: name.trim(),
          order: parsedOrder,
        })
      }
      setModalOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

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
    <Card>
      <CardHeader className="flex items-center justify-between gap-2">
        <div>
          <CardTitle>Niveaux scolaires</CardTitle>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Ordre de progression des niveaux (ex. CP1 à CM2).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}>
            Importer (Excel)
          </Button>
          <Button size="sm" onClick={openCreate}>
            Ajouter un niveau
          </Button>
        </div>
      </CardHeader>
      <CardContent>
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
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th className="py-2 pr-4">Ordre</th>
                  <th className="py-2 pr-4">Nom</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {levels.map((level) => (
                  <tr key={level.id}>
                    <td className="py-2.5 pr-4">{level.order}</td>
                    <td className="py-2.5 pr-4 font-medium text-[var(--color-text)]">
                      {level.name}
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <Button size="sm" variant="secondary" onClick={() => openEdit(level)}>
                        Modifier
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[var(--color-danger)] hover:text-[var(--color-danger)]"
                        onClick={() => {
                          setDeleteError(null)
                          setDeleteTarget(level)
                        }}
                      >
                        Supprimer
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Modifier le niveau ${editing.name}` : 'Ajouter un niveau'}
      >
        <form id="level-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && <Alert variant="danger">{formError}</Alert>}
          <Input
            label="Nom du niveau"
            placeholder="Ex. SIL"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            required
          />
          <Input
            label="Ordre (optionnel)"
            type="number"
            min={1}
            placeholder="Automatique si laissé vide"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
            error={fieldErrors.order}
          />
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              isLoading={createLevel.isPending || updateLevel.isPending}
            >
              Enregistrer
            </Button>
          </div>
        </form>
      </Modal>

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
    </Card>
    </section>
  )
}
