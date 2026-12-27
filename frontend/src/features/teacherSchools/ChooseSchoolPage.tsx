import { Navigate } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth/AuthContext'
import { PaperPage } from '../../components/PaperPage'
import { Alert, Button } from '../../components/ui'
import { getDefaultHomeRoute } from '../../config/navigation'
import { CHOOSE_POST_PATH } from '../spaces/hooks'
import { useLastSchoolId, useOpenSchool, useTeacherSchoolsQuery } from './hooks'
import { SchoolRegister } from './SchoolRegister'
import { TeacherSchoolRequests } from './TeacherSchoolRequests'

export function ChooseSchoolPage() {
  const { user, openedSpace } = useAuth()
  const { data, error, isPending, refetch } = useTeacherSchoolsQuery()
  const lastSchoolId = useLastSchoolId()
  const openSchool = useOpenSchool()
  const schools = data?.results ?? []

  if (openedSpace) return <Navigate to={CHOOSE_POST_PATH} replace />
  if (user && user.role !== 'TEACHER') {
    return <Navigate to={getDefaultHomeRoute(user.role)} replace />
  }

  return (
    <PaperPage
      title="Dans quelle école travaillez-vous maintenant ?"
      subtitle="Vous pourrez changer d’école à tout moment depuis le menu."
    >
      <TeacherSchoolRequests />

      {error && (
        <Alert variant="danger" title="Vos écoles n’ont pas pu être chargées">
          <p>{getHumanErrorMessage(error)}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </Alert>
      )}
      {isPending && <p role="status">Chargement de vos écoles...</p>}
      {data && schools.length === 0 && (
        <p className="max-w-2xl rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-sm">
          Aucune école ne vous donne accès pour le moment. Si c’est une erreur, contactez la
          direction de votre école.
        </p>
      )}
      <ul aria-label="Vos écoles" className="grid gap-8 md:grid-cols-2">
        {schools.map((school, index) => (
          <li key={school.id}>
            <SchoolRegister
              school={school}
              index={index}
              isLast={schools.length > 1 && school.id === lastSchoolId}
              onOpen={() => openSchool(school)}
            />
          </li>
        ))}
      </ul>
    </PaperPage>
  )
}
