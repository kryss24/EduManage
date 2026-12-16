import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { hasFeatureAccess, ROLE_LABELS, useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
} from '../../components/ui'
import { AcademicYearsSection } from './AcademicYearsSection'
import { LevelsSection } from './LevelsSection'

type SettingsTab = 'profile' | 'security' | 'general' | 'notifications' | 'users'

function computePasswordStrength(password: string): {
  score: number
  label: string
  colorClass: string
} {
  if (!password) {
    return { score: 0, label: 'Saisissez un mot de passe', colorClass: 'bg-gray-200' }
  }
  let score = 0
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1

  if (score <= 1) return { score: 25, label: 'Faible', colorClass: 'bg-red-500' }
  if (score <= 2) return { score: 55, label: 'Moyen', colorClass: 'bg-amber-500' }
  if (score === 3) return { score: 80, label: 'Bon', colorClass: 'bg-emerald-500' }
  return { score: 100, label: 'Fort', colorClass: 'bg-[var(--color-primary)]' }
}

export function SettingsPage() {
  const { user, permissions, effectiveSchoolId, changePassword } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const canManageAcademics = hasFeatureAccess(permissions, 'classrooms', 'A')
  const requestedTab = searchParams.get('tab') as SettingsTab | null
  const activeTab: SettingsTab =
    requestedTab &&
    ['profile', 'security', 'general', 'notifications', 'users'].includes(requestedTab)
      ? requestedTab
      : 'profile'

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwdError, setPwdError] = useState<string | null>(null)
  const [pwdFieldErrors, setPwdFieldErrors] = useState<Record<string, string>>({})
  const [pwdSubmitting, setPwdSubmitting] = useState(false)

  const strength = computePasswordStrength(newPassword)

  const selectTab = (tab: SettingsTab) => {
    setSearchParams({ tab })
  }

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setPwdError(null)
    setPwdFieldErrors({})

    if (newPassword !== confirmPassword) {
      setPwdFieldErrors({ confirm_password: 'Les mots de passe ne correspondent pas.' })
      return
    }

    setPwdSubmitting(true)
    try {
      await changePassword(oldPassword, newPassword)
      navigate('/login', { replace: true })
    } catch (err) {
      setPwdFieldErrors(extractFieldErrors(err))
      setPwdError(getHumanErrorMessage(err))
    } finally {
      setPwdSubmitting(false)
    }
  }

  const tabs: Array<{ id: SettingsTab; label: string; visible: boolean }> = [
    { id: 'profile', label: 'Profil', visible: true },
    { id: 'security', label: 'Sécurité', visible: true },
    { id: 'general', label: 'Général', visible: canManageAcademics },
    { id: 'notifications', label: 'Notifications', visible: true },
    { id: 'users', label: 'Utilisateurs', visible: true },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Paramètres</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Gérez votre profil, la sécurité du compte et la configuration de l’école.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <Card className="lg:col-span-1">
          <CardContent className="p-2">
            <div role="tablist" aria-label="Sections des paramètres" className="space-y-1">
              {tabs
                .filter((t) => t.visible)
                .map((tab) => {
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
          {activeTab === 'profile' && (
            <Card>
              <CardHeader>
                <CardTitle>Informations personnelles</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-[var(--color-text-muted)]">
                  Ces informations sont actuellement en lecture seule.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Prénom" value={user?.first_name ?? ''} readOnly />
                  <Input label="Nom" value={user?.last_name ?? ''} readOnly />
                  <Input label="Adresse e-mail" value={user?.email ?? ''} readOnly />
                  <Input
                    label="Téléphone"
                    value={user?.phone ?? 'Non renseigné'}
                    readOnly
                  />
                  <Input
                    label="Rôle"
                    value={user ? ROLE_LABELS[user.role] : ''}
                    readOnly
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'security' && (
            <Card>
              <CardHeader>
                <CardTitle>Sécurité du compte</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
                  {pwdError && <Alert variant="danger">{pwdError}</Alert>}
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Le nouveau mot de passe doit contenir au moins 12 caractères et ne pas être
                    entièrement numérique. Après validation, toutes vos sessions seront déconnectées.
                  </p>

                  <Input
                    label="Mot de passe actuel"
                    type="password"
                    autoComplete="current-password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    error={pwdFieldErrors.old_password}
                    required
                  />

                  <div>
                    <Input
                      label="Nouveau mot de passe"
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      error={pwdFieldErrors.new_password}
                      required
                    />
                    <div className="mt-2 space-y-1">
                      <div className="h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${strength.colorClass}`}
                          style={{ width: `${strength.score}%` }}
                        />
                      </div>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Force du mot de passe : <strong>{strength.label}</strong>
                      </p>
                    </div>
                  </div>

                  <Input
                    label="Confirmer le nouveau mot de passe"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    error={pwdFieldErrors.confirm_password}
                    required
                  />

                  <Button type="submit" isLoading={pwdSubmitting}>
                    Mettre à jour le mot de passe
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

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

          {activeTab === 'notifications' && (
            <Card>
              <CardHeader className="flex items-center justify-between">
                <CardTitle>Notifications</CardTitle>
                <Badge variant="info">Disponible prochainement</Badge>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-[var(--color-text-muted)]">
                  Les préférences de notification seront configurables dans une prochaine version.
                </p>
              </CardContent>
            </Card>
          )}

          {activeTab === 'users' && (
            <Card>
              <CardHeader className="flex items-center justify-between">
                <CardTitle>Utilisateurs de l’école</CardTitle>
                <Badge variant="info">Disponible en F2</Badge>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-[var(--color-text-muted)]">
                  La création, la désactivation et la réinitialisation des comptes seront ajoutées
                  au sprint F2.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
