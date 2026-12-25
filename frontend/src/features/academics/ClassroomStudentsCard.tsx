import type { UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { ClassroomDto } from '../../api/generated/schema'
import type { PaginatedResponse } from '../../api/pagination'
import type { StudentListItemDto } from '../../api/types/students'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui'

interface ClassroomStudentsCardProps {
  canReadStudents: boolean
  classroom: ClassroomDto
  studentsQuery: UseQueryResult<PaginatedResponse<StudentListItemDto>, Error>
  enrolledStudents: StudentListItemDto[]
}

export function ClassroomStudentsCard({
  canReadStudents,
  classroom,
  studentsQuery,
  enrolledStudents,
}: ClassroomStudentsCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Élèves</CardTitle>
        {canReadStudents && (
          <Link
            to={`/students?classroom=${classroom.id}`}
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            Voir la liste complète
          </Link>
        )}
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!canReadStudents ? (
          <p className="text-[var(--color-text-muted)]">
            Effectif inscrit : <strong>{classroom.students_count}</strong> élève
            {classroom.students_count > 1 ? 's' : ''}.
          </p>
        ) : studentsQuery.isLoading ? (
          <p className="text-[var(--color-text-muted)]">Chargement des élèves...</p>
        ) : enrolledStudents.length === 0 ? (
          <p className="text-[var(--color-text-muted)]">
            Aucun élève inscrit dans cette classe pour le moment.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)]">
            {enrolledStudents.slice(0, 6).map((s) => (
              <li key={s.id} className="py-2 flex items-center justify-between gap-2">
                <Link
                  to={`/students/${s.id}`}
                  className="min-w-0 truncate font-medium text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                >
                  {s.last_name} {s.first_name}
                </Link>
                <span className="shrink-0 text-xs font-mono text-[var(--color-text-muted)]">
                  {s.matricule}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
