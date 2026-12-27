import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { requestPasswordReset } from '../../api/resources/auth'
import { BrandLogo } from '../../components/BrandLogo'
import { Alert, Button, Card, CardContent, Input } from '../../components/ui'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [fieldError, setFieldError] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setFieldError(undefined)
    setSubmitting(true)
    try {
      const response = await requestPasswordReset({ email: email.trim() })
      setSubmittedMessage(response.detail)
    } catch (err) {
      const fields = extractFieldErrors(err)
      setFieldError(fields.email)
      if (!fields.email) {
        setError(getHumanErrorMessage(err))
      }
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
              <h1 className="text-xl font-bold text-[var(--color-text)]">Mot de passe oublié</h1>
              <p className="text-sm text-[var(--color-text-muted)]">
                Saisissez votre adresse e-mail pour recevoir un lien de réinitialisation.
              </p>
            </div>

            {submittedMessage ? (
              <div className="space-y-4">
                <Alert variant="success">{submittedMessage}</Alert>
                <div className="text-center">
                  <Link
                    to="/login"
                    className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Retour à la connexion
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && <Alert variant="danger">{error}</Alert>}

                <Input
                  label="Adresse e-mail"
                  type="email"
                  autoComplete="email"
                  placeholder="nom@ecole.cm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={fieldError}
                  required
                />

                <Button type="submit" isLoading={submitting} className="w-full" size="lg">
                  Envoyer le lien de réinitialisation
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
