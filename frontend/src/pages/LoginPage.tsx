import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DEMO_SESSIONS, ROLE_LABELS, useAuth } from '../auth'
import { BrandLogo } from '../components/BrandLogo'
import { Alert, Button, Card, CardContent, Input } from '../components/ui'
import { getDefaultHomeRoute } from '../config/navigation'
import type { UserRole } from '../types/auth'

const DEMO_ROLES: UserRole[] = [
  'SCHOOL_ADMIN',
  'TEACHER',
  'CASHIER',
  'PARENT',
  'SUPER_ADMIN',
]

export function LoginPage() {
  const { loginWithEmail, loginAsRole, isMockMode } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const role = await loginWithEmail(email, password)
      navigate(getDefaultHomeRoute(role), { replace: true })
    } catch {
      setError('Identifiants invalides.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDemoLogin = (role: UserRole) => {
    loginAsRole(role)
    navigate(getDefaultHomeRoute(role), { replace: true })
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <Card>
          <CardContent className="p-6 sm:p-8">
            <div className="flex justify-center mb-5">
              <BrandLogo />
            </div>
            <h1 className="text-xl font-bold text-center text-[var(--color-text)]">
              Connexion
            </h1>
            <p className="text-sm text-center text-[var(--color-text-muted)] mt-1 mb-6">
              Connectez-vous pour accéder à votre espace EduManage.
            </p>

            {error && (
              <Alert variant="danger" className="mb-4">
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Adresse e-mail"
                type="email"
                autoComplete="email"
                placeholder="nom@ecole.cm"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-[var(--color-text)]"
                  >
                    Mot de passe
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Mot de passe oublié ?
                  </Link>
                </div>
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  rightAction={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                      aria-label={
                        showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                      }
                    >
                      {showPassword ? 'Masquer' : 'Afficher'}
                    </button>
                  }
                />
              </div>

              <Button type="submit" isLoading={submitting} className="w-full" size="lg">
                Se connecter
              </Button>
            </form>
          </CardContent>
        </Card>

        {isMockMode && (
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-semibold text-[var(--color-text)] mb-2">
                Mode démo temporaire (SCRUM-6) — Connexion rapide :
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ROLES.map((role) => (
                  <Button
                    key={role}
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDemoLogin(role)}
                    title={DEMO_SESSIONS[role].user.email}
                  >
                    {ROLE_LABELS[role]}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
