import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { renderApp, seedMockSessionCookie } from '../test/renderApp'

describe('LandingPage (/)', () => {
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
