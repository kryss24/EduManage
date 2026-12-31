import type { StudentListItemDto } from '../../api/types/students'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { formatDateFr } from '../../utils/formatters'
import { DocumentSheet, FilledZones, type SheetContent } from '../templates/DocumentSheet'
import type { CardDesign } from './StudentCard'

interface CardFrontProps {
  student: StudentListItemDto
  design: CardDesign
  school: SheetContent
  /** Contenu du QR ; absent : place laissée vide */
  code?: string
  isSelected?: boolean
}

/** Recto de la carte, comme il sera imprimé. */
export function CardFront({ student, design, school, code, isSelected = false }: CardFrontProps) {
  const photo = useProtectedImage(student.photo_refused ? null : student.photo_url)
  const content: SheetContent = {
    texts: {
      ...school.texts,
      student_name: `${student.first_name} ${student.last_name}`,
      matricule: student.matricule,
      classroom: student.current_enrollment?.classroom_name ?? '',
      birth_date: formatDateFr(student.birth_date),
      year: student.current_enrollment?.academic_year_label ?? '',
      qr_code: code,
    },
    images: { ...school.images, photo },
  }
  return (
    <DocumentSheet
      paper={design.paper}
      background={design.background}
      className={`rounded-lg shadow-sm ring-1 ${
        isSelected ? 'ring-2 ring-[var(--color-primary)]' : 'ring-[var(--color-border)]'
      }`}
    >
      {design.isStandard && <StandardLines />}
      <FilledZones zones={design.zones} paper={design.paper} content={content} />
    </DocumentSheet>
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
