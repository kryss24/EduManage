import { Component, type ReactNode } from 'react'
import { Button } from './ui'

interface Props {
  /** Change à chaque page : une erreur ne reste pas affichée après une navigation. */
  resetKey: string
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Page dont le code n'a pas pu être téléchargé (coupure réseau ou nouvelle version en ligne). */
function isLoadingError(error: Error): boolean {
  return /dynamically imported module|importing a module|Failed to fetch|preload/i.test(
    error.message,
  )
}

export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    const loadingFailed = isLoadingError(error)
    return (
      <div
        role="alert"
        className="mx-auto my-8 max-w-lg rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center"
      >
        <h1 className="text-xl">
          {loadingFailed ? 'Page non chargée' : 'Cette page a rencontré un problème'}
        </h1>
        <p className="mt-1 mb-4 text-sm text-[var(--color-text-muted)]">
          {loadingFailed
            ? 'Vérifiez votre connexion, puis rechargez la page.'
            : 'Le reste de l’application fonctionne : réessayez ou changez de page.'}
        </p>
        <Button
          onClick={() =>
            loadingFailed ? window.location.reload() : this.setState({ error: null })
          }
        >
          {loadingFailed ? 'Recharger la page' : 'Réessayer'}
        </Button>
      </div>
    )
  }
}
