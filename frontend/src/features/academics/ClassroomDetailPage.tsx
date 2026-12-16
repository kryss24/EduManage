import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth'
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle } from '../../components/ui'
import { useClassroomQuery } from './hooks'

const PLACEHOLDER_SECTIONS = [
  {
    title: 'Élèves',
    description: 'Liste des élèves inscrits et effectifs détaillés (prévu en F2).',
  },
  {
    title: 'Enseignants',
    description: 'Titulaires français et anglais affectés à la classe (prévu en F2).',
  },
  {
    title: 'Matières',
    description: 'Matières enseignées et coefficients associés (prévu en F2).',
  },
  {
    title: 'Classement',
    description: 'Moyennes de classe et classement par séquence (prévu en F4 / F5).',
  },
]

export function ClassroomDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const query = useClassroomQuery(id)
  const backPath = user?.role === 'TEACHER' ? '/my-classes' : '/classrooms'

  if (query.isLoading) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]" role="status">
        Chargement de la classe...
      </p>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-4">
        <Link to={backPath} className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux classes
        </Link>
        <Alert variant="danger">
          {query.error ? getHumanErrorMessage(query.error) : 'Classe introuvable.'}
        </Alert>
      </div>
    )
  }

  const classroom = query.data

  return (
    <div className="space-y-6">
      <div>
        <Link to={backPath} className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux classes
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-text)]">{classroom.name}</h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              Niveau {classroom.level_name} · Année {classroom.academic_year_label}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="info">{classroom.level_name}</Badge>
            <Badge variant="success">{classroom.students_count} élèves</Badge>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PLACEHOLDER_SECTIONS.map((section) => (
          <Card key={section.title}>
            <CardHeader className="flex items-center justify-between">
              <CardTitle>{section.title}</CardTitle>
              <Badge variant="neutral">Disponible prochainement</Badge>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-[var(--color-text-muted)]">{section.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
