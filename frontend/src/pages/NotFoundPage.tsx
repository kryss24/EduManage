import { Link } from 'react-router-dom'
import { Card, CardContent } from '../components/ui'

export function NotFoundPage() {
  return (
    <main className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
      <Card className="max-w-md w-full text-center">
        <CardContent className="p-8 space-y-4">
          <p className="text-4xl font-bold text-[var(--color-primary)]">404</p>
          <h1 className="text-xl font-semibold text-[var(--color-text)]">Page introuvable</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            La page demandée n’existe pas ou a été déplacée.
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
          >
            Retour à l’accueil
          </Link>
        </CardContent>
      </Card>
    </main>
  )
}
