import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MockAuthProvider, ProtectedRoute, useAuth } from './auth'
import { getDefaultHomeRoute } from './config/navigation'
import { AppLayout } from './layouts/AppLayout'
import { ParentLayout } from './layouts/ParentLayout'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

function RootRedirect() {
  const { isAuthenticated, user } = useAuth()
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />
  }
  return <Navigate to={getDefaultHomeRoute(user.role)} replace />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/forgot-password"
        element={
          <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
            <div className="max-w-md w-full">
              <PlaceholderPage
                title="Mot de passe oublié"
                description="La réinitialisation du mot de passe sera disponible prochainement."
                sprintLabel="F2"
              />
            </div>
          </div>
        }
      />

      <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CASHIER']} />}>
        <Route element={<AppLayout />}>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}>
                <PlaceholderPage
                  title="Tableau de bord"
                  description="Les indicateurs de l'établissement seront affichés ici."
                  sprintLabel="F6"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/schools"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']} feature="tenants">
                <PlaceholderPage
                  title="Écoles"
                  description="Gestion des établissements de la plateforme."
                  sprintLabel="F2"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/classrooms"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN']} feature="classrooms">
                <PlaceholderPage
                  title="Classes"
                  description="Gestion des classes et niveaux de l'école."
                  sprintLabel="F1"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-classes"
            element={
              <ProtectedRoute allowedRoles={['TEACHER']} feature="classrooms">
                <PlaceholderPage
                  title="Mes classes"
                  description="Classes assignées à l'enseignant."
                  sprintLabel="F1"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/students"
            element={
              <ProtectedRoute feature="students">
                <PlaceholderPage
                  title="Élèves"
                  description="Dossiers des élèves et inscriptions."
                  sprintLabel="F2"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teachers"
            element={
              <ProtectedRoute feature="teachers">
                <PlaceholderPage
                  title="Enseignants"
                  description="Équipe pédagogique et affectations."
                  sprintLabel="F2"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/subjects"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN']} feature="classrooms" minLevel="A">
                <PlaceholderPage
                  title="Matières"
                  description="Programme et coefficients par classe."
                  sprintLabel="F2"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grades"
            element={
              <ProtectedRoute feature="grades">
                <PlaceholderPage
                  title="Notes"
                  description="Saisie et validation des notes par séquence."
                  sprintLabel="F3 / F4"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance"
            element={
              <ProtectedRoute feature="tuition_payments" minLevel="E">
                <PlaceholderPage
                  title="Finance"
                  description="Pensions, paiements, reçus et salaires."
                  sprintLabel="F3 / F4 / F5"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute feature="school_settings">
                <PlaceholderPage
                  title="Paramètres"
                  description="Profil, sécurité, calendrier scolaire et niveaux."
                  sprintLabel="F1"
                />
              </ProtectedRoute>
            }
          />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['PARENT']} />}>
        <Route element={<ParentLayout />}>
          <Route
            path="/parent"
            element={
              <PlaceholderPage
                title="Accueil parent"
                description="Synthèse scolaire et pension de vos enfants."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/results"
            element={
              <PlaceholderPage
                title="Résultats"
                description="Notes et bulletins publiés par séquence."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/support"
            element={
              <PlaceholderPage
                title="Assistance"
                description="Messagerie et demandes auprès de l'école."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/notifications"
            element={
              <PlaceholderPage
                title="Notifications"
                description="Alertes scolaires et paiements."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/profile"
            element={
              <PlaceholderPage
                title="Profil parent"
                description="Informations personnelles et sécurité."
                sprintLabel="F5"
              />
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <MockAuthProvider>
        <AppRoutes />
      </MockAuthProvider>
    </BrowserRouter>
  )
}

export default App
