import { useState, type FormEvent } from 'react'
import { extractListErrors, getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto } from '../../api/generated/schema'
import { Alert, Badge, Button, Input, Modal } from '../../components/ui'
import { useClassroomTeachersQuery } from '../teachers/hooks'
import { SUBJECT_CATALOG } from './catalog'
import { useSubjectMutations, useSubjectsQuery } from './hooks'

export interface BulkSubjectsModalProps {
  isOpen: boolean
  onClose: () => void
  classrooms: ClassroomDto[]
  defaultClassroomId?: string
  onSaved?: (message: string) => void
}

function BulkSubjectsBody({
  classrooms,
  defaultClassroomId,
  onClose,
  onSaved,
}: Omit<BulkSubjectsModalProps, 'isOpen'>) {
  const [classroomId, setClassroomId] = useState(
    defaultClassroomId || classrooms[0]?.id || '',
  )
  const [filterText, setFilterText] = useState('')
  const [selectedNames, setSelectedNames] = useState<Set<string>>(() => new Set())
  const [coefficients, setCoefficients] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {}
    for (const item of SUBJECT_CATALOG) {
      initial[item.name] = item.defaultCoefficient
    }
    return initial
  })
  const [error, setError] = useState<string | null>(null)

  const teachersQuery = useClassroomTeachersQuery(classroomId || undefined)
  const existingSubjectsQuery = useSubjectsQuery({
    classroom: classroomId || undefined,
    page_size: 100,
  })
  const { bulkCreateSubjects } = useSubjectMutations()

  const frTeacher = teachersQuery.data?.fr_teacher ?? null
  const enTeacher = teachersQuery.data?.en_teacher ?? null
  const existingNames = new Set(
    (existingSubjectsQuery.data?.results ?? []).map((s) => s.name.toLowerCase()),
  )

  const visibleCatalog = SUBJECT_CATALOG.filter((item) =>
    item.name.toLowerCase().includes(filterText.trim().toLowerCase()),
  )

  const toggleItem = (name: string) => {
    setSelectedNames((prev) => {
      const next = new Set(prev)
      if (next.has(name)) {
        next.delete(name)
      } else {
        next.add(name)
      }
      return next
    })
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!classroomId) {
      setError('Sélectionnez une classe.')
      return
    }
    const items = Array.from(selectedNames)
      .map((name) => {
        const meta = SUBJECT_CATALOG.find((c) => c.name === name)!
        const assignedTeacher = meta.section === 'FR' ? frTeacher : enTeacher
        return {
          name,
          coefficient: Number(coefficients[name] ?? meta.defaultCoefficient),
          teacher: assignedTeacher?.teacher_id ?? '',
        }
      })
      .filter((item) => item.teacher !== '')

    if (items.length === 0) {
      setError('Sélectionnez au moins une matière dont la section possède un enseignant affecté.')
      return
    }

    try {
      const result = await bulkCreateSubjects.mutateAsync({
        classroom: classroomId,
        items,
      })
      onSaved?.(`${result.count} matière${result.count > 1 ? 's ajoutées' : ' ajoutée'} à la classe.`)
      onClose()
    } catch (err) {
      setError(extractListErrors(err, 'items').join('\n') || getHumanErrorMessage(err))
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <Alert variant="danger">
          <span className="whitespace-pre-line">{error}</span>
        </Alert>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="bulk-subject-classroom"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Classe cible
          </label>
          <select
            id="bulk-subject-classroom"
            value={classroomId}
            onChange={(e) => {
              setClassroomId(e.target.value)
              setSelectedNames(new Set())
            }}
            required
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Sélectionner une classe...</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.academic_year_label})
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Filtrer le catalogue"
          placeholder="Ex. Mathématiques, English..."
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
      </div>

      {classroomId && (!frTeacher || !enTeacher) && (
        <Alert variant="warning">
          {!frTeacher && !enTeacher
            ? "Aucun enseignant FR ou EN n'est encore affecté à cette classe. Affectez d'abord les titulaires depuis le détail de la classe."
            : !frTeacher
              ? 'Titulaire Français manquant : seules les matières anglophones peuvent être ajoutées.'
              : 'Titulaire Anglais manquant : seules les matières francophones peuvent être ajoutées.'}
        </Alert>
      )}

      <div className="max-h-64 overflow-y-auto divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-lg">
        {visibleCatalog.map((item) => {
          const teacher = item.section === 'FR' ? frTeacher : enTeacher
          const alreadyInClass = existingNames.has(item.name.toLowerCase())
          const disabled = !teacher || alreadyInClass
          const checked = selectedNames.has(item.name)

          return (
            <div
              key={item.name}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm bg-[var(--color-surface)]"
            >
              <label className="flex items-center gap-2.5 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => toggleItem(item.name)}
                  className="rounded border-[var(--color-border)]"
                />
                <span className="font-medium text-[var(--color-text)]">{item.name}</span>
                <Badge variant={item.section === 'FR' ? 'info' : 'success'}>
                  {item.section}
                </Badge>
                {alreadyInClass && <Badge variant="neutral">Déjà ajoutée</Badge>}
                {!teacher && !alreadyInClass && (
                  <span className="text-xs text-[var(--color-text-muted)]">
                    (titulaire {item.section} requis)
                  </span>
                )}
              </label>

              <div className="flex items-center gap-2">
                <label
                  htmlFor={`bulk-coef-${item.name}`}
                  className="text-xs text-[var(--color-text-muted)]"
                >
                  Coef.
                </label>
                <input
                  id={`bulk-coef-${item.name}`}
                  type="number"
                  min={1}
                  max={20}
                  disabled={disabled}
                  value={coefficients[item.name] ?? item.defaultCoefficient}
                  onChange={(e) =>
                    setCoefficients((prev) => ({
                      ...prev,
                      [item.name]: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-16 border border-[var(--color-border)] rounded px-2 py-1 text-xs text-center bg-[var(--color-surface)]"
                />
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Annuler
        </Button>
        <Button
          type="submit"
          disabled={selectedNames.size === 0}
          isLoading={bulkCreateSubjects.isPending}
        >
          Ajouter la sélection ({selectedNames.size})
        </Button>
      </div>
    </form>
  )
}

export function BulkSubjectsModal({
  isOpen,
  onClose,
  classrooms,
  defaultClassroomId,
  onSaved,
}: BulkSubjectsModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" title="Ajout groupé de matières">
      {isOpen && (
        <BulkSubjectsBody
          key={defaultClassroomId || 'default'}
          classrooms={classrooms}
          defaultClassroomId={defaultClassroomId}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Modal>
  )
}
