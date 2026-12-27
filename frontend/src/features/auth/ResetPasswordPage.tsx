import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { confirmPasswordReset } from '../../api/resources/auth'
import { BrandLogo } from '../../components/BrandLogo'
import { Alert, Button, Card, CardContent, Input } from '../../components/ui'
import { computePasswordStrength } from '../../utils/password'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const tokenFromUrl = searchParams.get('token') ?? ''

  const [token, setToken] = useState(tokenFromUrl)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const strength = computePasswordStrength(newPassword)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setFieldErrors({})

    if (newPassword !== confirmPassword) {
      setFieldErrors({ confirm_password: 'Les deux mots de passe ne correspondent pas.' })
      return
    }

    setSubmitting(true)
    try {
      const response = await confirmPasswordReset({
        token: token.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      setSuccessMessage(response.detail)
    } catch (err) {
      const fields = extractFieldErrors(err)
      setFieldErrors(fields)
      setError(getHumanErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <Card>
          <CardContent className="p-6 sm:p-8 space-y-5">
            <div className="flex justify-center">
              <BrandLogo />
            </div>

            <div className="text-center space-y-1">
              <h1 className="text-xl font-bold text-[var(--color-text)]">Nouveau mot de passe</h1>
              <p className="text-sm text-[var(--color-text-muted)]">
                Choisissez un mot de passe d’au moins 12 caractères.
              </p>
            </div>

            {successMessage ? (
              <div className="space-y-4">
                <Alert variant="success">{successMessage}</Alert>
                <div className="text-center">
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
                  >
                    Se connecter
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && <Alert variant="danger">{error}</Alert>}

                {!tokenFromUrl && (
                  <Input
                    label="Jeton de réinitialisation"
                    placeholder="Collez le jeton reçu par e-mail"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    error={fieldErrors.token}
                    required
                  />
                )}

                <div>
                  <Input
                    label="Nouveau mot de passe"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    error={fieldErrors.new_password}
                    required
                    rightAction={
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                      >
                        {showPassword ? 'Masquer' : 'Afficher'}
                      </button>
                    }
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
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  error={fieldErrors.confirm_password}
                  required
                />

                <Button type="submit" isLoading={submitting} className="w-full" size="lg">
                  Enregistrer le nouveau mot de passe
                </Button>

                <div className="text-center">
                  <Link
                    to="/login"
                    className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Retour à la connexion
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
