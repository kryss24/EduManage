import type { SubjectDto } from '../../api/types/teachersSubjects'
import { Button, SectionStamp } from '../../components/ui'
import type { InlineCoefficient } from './useInlineCoefficient'

interface SubjectCellsProps {
  subject: SubjectDto
  coefficients: InlineCoefficient
  isSaving: boolean
  onEdit: () => void
  onDelete: () => void
}

/** Cellules enseignant, coefficient et actions, communes aux deux affichages. */
export function SubjectCells({
  subject,
  coefficients,
  isSaving,
  onEdit,
  onDelete,
}: SubjectCellsProps) {
  const draftCoef = coefficients.editingCoefs[subject.id]
  const currentCoefValue = draftCoef ?? String(subject.coefficient)
  const isDirty = draftCoef !== undefined && draftCoef !== String(subject.coefficient)

  return (
    <>
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-2">
          <SectionStamp section={subject.teacher_section} />
          <span className="whitespace-nowrap text-[var(--color-text)]">{subject.teacher_name}</span>
        </div>
      </td>
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={20}
            aria-label={`Coefficient de ${subject.name} (${subject.classroom_name})`}
            value={currentCoefValue}
            onChange={(e) =>
              coefficients.setEditingCoefs((prev) => ({
                ...prev,
                [subject.id]: e.target.value,
              }))
            }
            className="handwriting-input"
          />
          {isDirty && (
            <Button
              type="button"
              size="sm"
              isLoading={isSaving}
              onClick={() => void coefficients.handleSaveInlineCoefficient(subject)}
            >
              Valider
            </Button>
          )}
        </div>
      </td>
      <td className="px-4 py-2.5">
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            className="text-action text-[var(--color-action)]"
            aria-label={`Modifier ${subject.name} (${subject.classroom_name})`}
            onClick={onEdit}
          >
            Modifier
          </button>
          <button
            type="button"
            className="text-action text-[var(--color-danger)]"
            aria-label={`Supprimer ${subject.name} (${subject.classroom_name})`}
            onClick={onDelete}
          >
            Supprimer
          </button>
        </div>
      </td>
    </>
  )
}
