import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth'
import { BrandLogo } from '../components/BrandLogo'
import { Alert, Button, Card, CardContent, Input } from '../components/ui'
import { resolveApiMode } from '../config/env'
import { getDefaultHomeRoute } from '../config/navigation'
import { InstallAppButton } from '../pwa/InstallAppButton'

const DemoAccountsCard =
  (import.meta.env.DEV || import.meta.env.MODE === 'demo') && resolveApiMode() === 'mock'
    ? lazy(() =>
        import('../components/dev/DemoAccountsCard').then((m) => ({
          default: m.DemoAccountsCard,
        })),
      )
    : null

export function LoginPage() {
  const {
    login,
    isAuthenticated,
    user,
    sessionExpiredMessage,
    clearSessionExpiredMessage,
  } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(getDefaultHomeRoute(user.role), { replace: true })
    }
  }, [isAuthenticated, user, navigate])

  const submitCredentials = async (targetEmail: string, targetPassword: string) => {
    setError(null)
    clearSessionExpiredMessage()
    setSubmitting(true)
    try {
      const role = await login(targetEmail, targetPassword)
      navigate(getDefaultHomeRoute(role), { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError('Trop de tentatives. Veuillez réessayer dans quelques minutes.')
      } else if (err instanceof ApiError && err.status === 401) {
        setError('Identifiants invalides.')
      } else if (err instanceof Error && err.message) {
        setError(err.message)
      } else {
        setError('Identifiants invalides.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void submitCredentials(email, password)
  }

  return (
    <main className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <Card>
          <CardContent className="p-6 sm:p-8">
            <div className="flex justify-center mb-5">
              <BrandLogo />
            </div>
            <h1 className="text-xl font-bold text-center text-[var(--color-text)]">Connexion</h1>
            <p className="text-sm text-center text-[var(--color-text-muted)] mt-1 mb-6">
              Connectez-vous pour accéder à votre espace EduManage.
            </p>

            {sessionExpiredMessage && !error && (
              <Alert variant="warning" className="mb-4">
                {sessionExpiredMessage}
              </Alert>
            )}

            {error && (
              <Alert variant="danger" className="mb-4">
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Adresse e-mail"
                type="email"
                name="email"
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
                  name="password"
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  rightAction={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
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
            <InstallAppButton className="mt-4 block w-full py-2 text-center text-sm font-medium text-[var(--color-primary)] hover:underline" />
          </CardContent>
        </Card>

        {DemoAccountsCard && (
          // Place réservée : la connexion ne bouge pas quand la liste arrive
          <Suspense fallback={<div className="h-[381px] sm:h-[213px]" />}>
            <DemoAccountsCard
              disabled={submitting}
              onSelectAccount={(demoEmail, demoPassword) => {
                setEmail(demoEmail)
                setPassword(demoPassword)
                void submitCredentials(demoEmail, demoPassword)
              }}
            />
          </Suspense>
        )}
      </div>
    </main>
  )
}
