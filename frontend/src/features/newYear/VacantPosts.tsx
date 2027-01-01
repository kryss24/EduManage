import { Alert } from '../../components/ui'
import { plural } from './answers'
import { useVacantPostsQuery } from './hooks'

/** Matières et cours repris de l'an passé, qui attendent un enseignant. */
export function VacantPosts({ classroom }: { classroom: string }) {
  const posts = useVacantPostsQuery().data?.results.filter((p) => p.classroom === classroom) ?? []
  if (posts.length === 0) return null
  return (
    <Alert variant="warning">
      {posts.map(({ section, subjects_count, lessons_count }) => (
        <p key={section}>
          Poste à pourvoir en {section === 'FR' ? 'français' : 'anglais'} :{' '}
          {plural(subjects_count, 'matière')}
          {lessons_count > 0 && ` et ${plural(lessons_count, 'cours', 'cours')}`} de l’an passé
          reviendront dès qu’un enseignant sera affecté à la classe.
        </p>
      ))}
    </Alert>
  )
}
