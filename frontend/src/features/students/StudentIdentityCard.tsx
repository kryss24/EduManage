import { Link } from 'react-router-dom'
import type { StudentDetailDto } from '../../api/types/students'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'

interface StudentIdentityCardProps {
  student: StudentDetailDto
}

export function StudentIdentityCard({ student }: StudentIdentityCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Profil et scolarité</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
          <span className="text-[var(--color-text-muted)]">Date de naissance</span>
          <span className="font-medium text-[var(--color-text)]">
            {formatDateFr(student.birth_date)}
          </span>
        </div>
        <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
          <span className="text-[var(--color-text-muted)]">Classe actuelle</span>
          <span className="font-medium text-[var(--color-text)]">
            {student.current_enrollment ? (
              <Link
                to={`/classrooms/${student.current_enrollment.classroom}`}
                className="text-[var(--color-primary)] hover:underline"
              >
                {student.current_enrollment.classroom_name}
              </Link>
            ) : (
              'Non inscrit'
            )}
          </span>
        </div>
        <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
          <span className="text-[var(--color-text-muted)]">Année scolaire</span>
          <span className="font-medium text-[var(--color-text)]">
            {student.current_enrollment?.academic_year_label ?? '—'}
          </span>
        </div>
        <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
          <span className="text-[var(--color-text-muted)]">Enseignant Français</span>
          <span className="font-medium text-[var(--color-text)]">
            {student.classroom_teachers.fr_teacher?.full_name ?? 'Non affecté'}
          </span>
        </div>
        <div className="flex justify-between gap-2 py-1">
          <span className="text-[var(--color-text-muted)]">Enseignant Anglais</span>
          <span className="font-medium text-[var(--color-text)]">
            {student.classroom_teachers.en_teacher?.full_name ?? 'Non affecté'}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
