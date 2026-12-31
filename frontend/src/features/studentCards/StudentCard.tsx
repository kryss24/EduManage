import type { ZoneDto } from '../../api/types/documentTemplates'
import type { StudentListItemDto } from '../../api/types/students'
import type { SheetContent } from '../templates/DocumentSheet'
import type { Paper } from '../templates/sheetStyle'
import { CardFront } from './CardFront'

/** Carte de l'école, ou celle d'EduManage (`background` absent). */
export interface CardDesign {
  paper: Paper
  zones: ZoneDto[]
  background?: string | null
  isStandard: boolean
}

interface StudentCardProps {
  student: StudentListItemDto
  design: CardDesign
  school: SheetContent
  /** QR d'exemple : le vrai code naît à l'impression */
  sampleCode?: string
  isSelected: boolean
  isPrinting: boolean
  onToggle: () => void
  onPrint: () => void
}

/** Recto de la carte d'un élève, comme il sera imprimé. */
export function StudentCard(props: StudentCardProps) {
  const { student, design, school, sampleCode, isSelected, isPrinting, onToggle, onPrint } = props
  const name = `${student.first_name} ${student.last_name}`
  return (
    <li className="flex flex-col justify-end gap-2">
      <CardFront
        student={student}
        design={design}
        school={school}
        code={sampleCode}
        isSelected={isSelected}
      />
      <div className="flex items-center justify-between gap-2 text-sm">
        <label className="flex min-h-9 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onToggle}
            aria-label={`Sélectionner ${name}`}
            className="size-4 accent-[var(--color-primary)]"
          />
          Sélectionner
        </label>
        <button
          type="button"
          aria-label={`Imprimer la carte de ${name}`}
          disabled={isPrinting}
          onClick={onPrint}
          className="text-action cursor-pointer text-[var(--color-primary)] disabled:cursor-default disabled:opacity-50"
        >
          Imprimer
        </button>
      </div>
    </li>
  )
}
