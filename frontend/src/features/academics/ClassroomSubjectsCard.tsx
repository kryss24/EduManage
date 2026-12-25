import type { UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { PaginatedResponse } from '../../api/pagination'
import type { SubjectDto } from '../../api/types/teachersSubjects'
import { Card, CardHeader, CardTitle, CardContent, Badge } from '../../components/ui'

interface ClassroomSubjectsCardProps {
  canAdminClass: boolean
  subjectsQuery: UseQueryResult<PaginatedResponse<SubjectDto>, Error>
  subjects: SubjectDto[]
}

export function ClassroomSubjectsCard({
  canAdminClass,
  subjectsQuery,
  subjects,
}: ClassroomSubjectsCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Matières</CardTitle>
        {canAdminClass && (
          <Link
            to="/subjects"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            Gérer les matières
          </Link>
        )}
      </CardHeader>
      <CardContent>
        {subjectsQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]">Chargement des matières...</p>
        ) : subjects.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Aucune matière configurée pour cette classe.
          </p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th scope="col" className="py-2 pr-3">
                    Matière
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Enseignant
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Coef.
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {subjects.map((subject) => (
                  <tr key={subject.id}>
                    <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                      {subject.name}
                    </th>
                    <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                      {subject.teacher_name} ({subject.teacher_section})
                    </td>
                    <td className="py-2 text-right">
                      <Badge variant="info">{subject.coefficient}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
