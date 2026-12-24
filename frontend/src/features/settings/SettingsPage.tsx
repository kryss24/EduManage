import { Navigate, useSearchParams } from 'react-router-dom'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Card, CardContent } from '../../components/ui'
import { AcademicYearsSection } from './AcademicYearsSection'
import { LevelsSection } from './LevelsSection'
import { UsersSection } from './UsersSection'

type SettingsTab = 'general' | 'users'

/** Configuration de l'école. Le profil et le mot de passe sont dans « Mon compte ». */
export function SettingsPage() {
  const { user, permissions, effectiveSchoolId } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const canManageAcademics = hasFeatureAccess(permissions, 'classrooms', 'A')
  const canManageUsers = hasFeatureAccess(permissions, 'school_settings', 'A')
  const tabs: Array<{ id: SettingsTab; label: string }> = [
    ...(canManageAcademics ? [{ id: 'general' as const, label: 'Année et niveaux' }] : []),
    ...(canManageUsers ? [{ id: 'users' as const, label: 'Utilisateurs' }] : []),
  ]
  const requestedTab = searchParams.get('tab')
  const activeTab = (tabs.find((tab) => tab.id === requestedTab) ?? tabs[0])?.id

  const selectTab = (tab: SettingsTab) => {
    setSearchParams({ tab })
  }

  // Sans droit sur l'école, il ne reste que le compte personnel.
  if (!activeTab) return <Navigate to="/account" replace />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Paramètres</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Années scolaires, niveaux et comptes utilisateurs de l’école.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <Card className="lg:col-span-1">
          <CardContent className="p-2">
            <div role="tablist" aria-label="Sections des paramètres" className="space-y-1">
              {tabs.map((tab) => {
                const selected = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => selectTab(tab.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      selected
                        ? 'bg-[var(--color-primary-light)] text-[var(--color-primary-hover)]'
                        : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-3 space-y-4" role="tabpanel">
          {activeTab === 'general' && canManageAcademics && (
            <>
              {user?.role === 'SUPER_ADMIN' && !effectiveSchoolId ? (
                <Alert variant="info" title="Sélection d'école requise">
                  Sélectionnez une école dans la barre supérieure pour configurer son calendrier et
                  ses niveaux.
                </Alert>
              ) : (
                <div className="space-y-6">
                  <AcademicYearsSection />
                  <LevelsSection />
                </div>
              )}
            </>
          )}

          {activeTab === 'users' && canManageUsers && (
            <>
              {user?.role === 'SUPER_ADMIN' && !effectiveSchoolId ? (
                <Alert variant="info" title="Sélection d'école requise">
                  Sélectionnez une école dans la barre supérieure pour gérer ses comptes
                  utilisateurs.
                </Alert>
              ) : (
                <UsersSection />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
