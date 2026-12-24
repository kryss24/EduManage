import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PersonAvatar,
} from '../../components/ui'
import { formatMoney, SECTION_LABELS } from '../../utils/formatters'
import { useTeacherQuery } from './hooks'

export function TeacherDetailPage() {
  const { id } = useParams<{ id: string }>()
  const query = useTeacherQuery(id)

  if (query.isLoading) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]" role="status">
        Chargement de la fiche enseignant...
      </p>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-4">
        <Link to="/teachers" className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux enseignants
        </Link>
        <Alert variant="danger">
          {query.error ? getHumanErrorMessage(query.error) : 'Enseignant introuvable.'}
        </Alert>
      </div>
    )
  }

  const teacher = query.data

  return (
    <div className="space-y-6">
      <div>
        <Link to="/teachers" className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux enseignants
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <PersonAvatar firstName={teacher.first_name} lastName={teacher.last_name} size="lg" />
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-text)]">
              {teacher.first_name} {teacher.last_name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <Badge variant={teacher.language_section === 'FR' ? 'info' : 'success'}>
                Section {SECTION_LABELS[teacher.language_section]}
              </Badge>
              <Badge variant={teacher.is_active ? 'success' : 'neutral'}>
                {teacher.is_active ? 'Actif' : 'Inactif'}
              </Badge>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Coordonnées et informations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2 py-1 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)] shrink-0">E-mail</span>
              <span className="font-medium text-[var(--color-text)] truncate text-right">{teacher.email}</span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">Téléphone</span>
              <span className="font-medium text-[var(--color-text)]">
                {teacher.phone || 'Non renseigné'}
              </span>
            </div>
            {teacher.monthly_salary !== undefined && (
              <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
                <span className="text-[var(--color-text-muted)]">Salaire mensuel</span>
                <span className="font-semibold text-[var(--color-text)]">
                  {teacher.monthly_salary !== null
                    ? formatMoney(teacher.monthly_salary)
                    : 'Non défini'}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2 py-1">
              <span className="text-[var(--color-text-muted)]">Matières enseignées</span>
              <span className="font-medium text-[var(--color-text)]">{teacher.subjects_count}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Classes affectées</CardTitle>
          </CardHeader>
          <CardContent>
            {teacher.assignments.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                Aucune classe affectée pour le moment.
              </p>
            ) : (
              <ul className="space-y-2">
                {teacher.assignments.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] text-sm"
                  >
                    <div>
                      <span className="font-medium text-[var(--color-text)]">
                        {a.classroom_name}
                      </span>
                      <span className="text-xs text-[var(--color-text-muted)] ml-2">
                        {a.academic_year_label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Link
                        to={`/classrooms/${a.classroom}`}
                        className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                      >
                        Voir la classe
                      </Link>
                      <Link
                        to={`/classrooms/${a.classroom}#classement`}
                        className="text-xs font-medium text-[var(--color-info)] hover:underline"
                      >
                        Bulletin & élèves
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Matières attribuées</CardTitle>
        </CardHeader>
        <CardContent>
          {teacher.subjects.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Aucune matière attribuée pour le moment.
            </p>
          ) : (
            <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                  <tr>
                    <th scope="col" className="py-2 pr-4">Matière</th>
                    <th scope="col" className="py-2 pr-4">Classe</th>
                    <th scope="col" className="py-2">Coefficient</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {teacher.subjects.map((subject) => (
                    <tr key={subject.id}>
                      <th scope="row" className="py-2 pr-4 font-medium text-[var(--color-text)]">
                        {subject.name}
                      </th>
                      <td className="py-2 pr-4 text-[var(--color-text-muted)]">
                        {subject.classroom_name}
                      </td>
                      <td className="py-2">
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
    </div>
  )
}
