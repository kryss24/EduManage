import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { axe } from 'vitest-axe'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { renderApp, seedMockSessionCookie } from '../test/renderApp'
import { LandingPage } from './LandingPage'

describe('LandingPage (/)', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('affiche la page marketing à la racine, et ouvre le cahier de chaque rôle', async () => {
    const user = userEvent.setup()
    renderApp(['/'])

    await screen.findByRole('heading', {
      name: 'Toute votre école, dans un seul cahier.',
    })
    expect(screen.getAllByRole('link', { name: 'Connexion' })[0]).toHaveAttribute('href', '/login')
    expect(screen.getAllByRole('link', { name: 'Tester la démo' })[0]).toHaveAttribute(
      'href',
      '/login',
    )

    // Ouvrir un cahier, à la souris puis au clavier
    await user.click(screen.getByRole('tab', { name: 'Caisse' }))
    expect(
      screen.getByRole('heading', { name: 'La caisse suit chaque tranche et remet les reçus' }),
    ).toBeInTheDocument()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    const parents = screen.getByRole('tab', { name: 'Parents' })
    expect(parents).toHaveFocus()
    expect(parents).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'Parents' })).toHaveTextContent(
      'depuis leur téléphone',
    )
  })

  it('ne parle pas de démo dans la vraie version', () => {
    vi.stubEnv('VITE_API_MODE', 'real')
    const { container } = render(
      <MemoryRouter>
        <AuthContext.Provider value={{ isAuthenticated: false, user: null } as AuthContextValue}>
          <LandingPage />
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    for (const link of screen.getAllByRole('link', { name: 'Se connecter' })) {
      expect(link).toHaveAttribute('href', '/login')
    }
    // Un seul bouton dans l'en-tête
    const header = within(screen.getByRole('banner'))
    expect(header.queryByRole('link', { name: 'Connexion' })).not.toBeInTheDocument()
    expect(container).not.toHaveTextContent(/démo|fictive/i)
  })

  it('respecte les règles d’accessibilité', async () => {
    const { container } = renderApp(['/'])
    await screen.findByRole('heading', { level: 1 })
    expect(await axe(container)).toHaveNoViolations()
  })

  it('adapte le bouton principal vers l’espace de l’utilisateur déjà connecté', async () => {
    seedMockSessionCookie('parent@ecole-demo-a.test')
    renderApp(['/'])

    const spaceLinks = await screen.findAllByRole('link', { name: 'Accéder à mon espace' })
    expect(spaceLinks[0]).toHaveAttribute('href', '/parent')
  })
})
