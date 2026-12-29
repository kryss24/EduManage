import type { ZoneDto } from '../../api/types/documentTemplates'
import type { StudentListItemDto } from '../../api/types/students'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { formatDateFr } from '../../utils/formatters'
import { DocumentSheet, FilledZones, type SheetContent } from '../templates/DocumentSheet'
import type { Paper } from '../templates/sheetStyle'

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
  isSelected: boolean
  isPrinting: boolean
  onToggle: () => void
  onPrint: () => void
}

/** Recto de la carte d'un élève, comme il sera imprimé. */
export function StudentCard(props: StudentCardProps) {
  const { student, design, school, isSelected, isPrinting, onToggle, onPrint } = props
  const photo = useProtectedImage(student.photo_refused ? null : student.photo_url)
  const name = `${student.first_name} ${student.last_name}`
  const content: SheetContent = {
    texts: {
      ...school.texts,
      student_name: name,
      matricule: student.matricule,
      classroom: student.current_enrollment?.classroom_name ?? '',
      birth_date: formatDateFr(student.birth_date),
      year: student.current_enrollment?.academic_year_label ?? '',
    },
    images: { ...school.images, photo },
  }
  return (
    <li className="flex flex-col justify-end gap-2">
      <DocumentSheet
        paper={design.paper}
        background={design.background}
        className={`rounded-lg shadow-sm ring-1 ${
          isSelected
            ? 'ring-2 ring-[var(--color-primary)]'
            : 'ring-[var(--color-border)]'
        }`}
      >
        {design.isStandard && <StandardLines />}
        <FilledZones zones={design.zones} paper={design.paper} content={content} />
      </DocumentSheet>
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

function StandardLines() {
  return (
    <svg viewBox="0 0 85.6 54" className="absolute inset-0 size-full" aria-hidden="true">
      <path d="M4 13.5h77.6" stroke="#032b61" strokeWidth="0.2" />
      <path d="M4 17h24v31H4z" fill="none" stroke="#a9b8cf" strokeWidth="0.2" />
      <g fontSize="2.1" fill="#5b6472">
        <text x="32" y="28">
          Classe
        </text>
        <text x="32" y="35.5">
          Né(e) le
        </text>
        <text x="32" y="43">
          Matricule
        </text>
      </g>
    </svg>
  )
}
