import { Navigate } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import logoUrl from '../../assets/logo.webp'
import { useAuth } from '../../auth/AuthContext'
import { Alert, Button } from '../../components/ui'
import { getDefaultHomeRoute } from '../../config/navigation'
import { LogoutWarning } from '../../layouts/LogoutWarning'
import { useLogout } from '../../layouts/useLogout'
import { useLastSchoolId, useOpenSchool, useTeacherSchoolsQuery } from './hooks'
import { SchoolRegister } from './SchoolRegister'
import { TeacherSchoolRequests } from './TeacherSchoolRequests'

export function ChooseSchoolPage() {
  const { user } = useAuth()
  const { data, error, isPending, refetch } = useTeacherSchoolsQuery()
  const lastSchoolId = useLastSchoolId()
  const openSchool = useOpenSchool()
  const logout = useLogout()
  const schools = data?.results ?? []

  if (user && user.role !== 'TEACHER') {
    return <Navigate to={getDefaultHomeRoute(user.role)} replace />
  }

  return (
    <div className="choose-school min-h-screen">
      <div className="mx-auto max-w-5xl px-3 sm:px-10">
        <div className="min-h-screen border-l-2 border-[var(--color-accent)] py-6 pl-4 sm:py-8 sm:pl-10">
          <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 pb-8">
            <img src={logoUrl} alt="EduManage" width={440} height={232} className="h-auto w-32" />
            <div className="flex flex-wrap items-center gap-x-5">
              <span className="text-sm font-medium">
                {user?.first_name} {user?.last_name}
              </span>
              <button
                type="button"
                onClick={() => void logout.request()}
                className="text-action min-h-11 text-sm text-[var(--color-text-muted)]"
              >
                Déconnexion
              </button>
            </div>
          </header>

          <main>
            <h1 className="font-cursive max-w-2xl text-2xl leading-relaxed text-[var(--color-primary)] sm:text-3xl sm:leading-relaxed">
              Dans quelle école travaillez-vous maintenant ?
            </h1>
            <p className="mt-3 mb-8 text-[var(--color-text-muted)]">
              Vous pourrez changer d’école à tout moment depuis le menu.
            </p>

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
          </main>
        </div>
      </div>
      <LogoutWarning logout={logout} />
    </div>
  )
}
