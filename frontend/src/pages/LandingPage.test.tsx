import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { renderApp, seedMockSessionCookie } from '../test/renderApp'

describe('LandingPage (/)', () => {
  it('affiche la page marketing à la racine, permet de changer de rôle et respecte axe', async () => {
    const user = userEvent.setup()
    const { container } = renderApp(['/'])

    await screen.findByRole('heading', {
      name: /Pilotez votre établissement scolaire avec clarté et sérénité/i,
    })
    expect(screen.getAllByRole('link', { name: 'Connexion' })[0]).toHaveAttribute('href', '/login')
    expect(screen.getAllByRole('link', { name: 'Tester la démo' })[0]).toHaveAttribute(
      'href',
      '/login',
    )

    // Bascule interactive des onglets de rôles
    const parentTab = screen.getByRole('tab', { name: 'Parent & Tuteur' })
    await user.click(parentTab)
    expect(parentTab).toHaveAttribute('aria-selected', 'true')
    expect(
      screen.getByRole('heading', {
        name: /Suivez la scolarité et les paiements de vos enfants depuis votre téléphone/i,
      }),
    ).toBeInTheDocument()

    expect(await axe(container)).toHaveNoViolations()
  })

  it('adapte le bouton principal vers l’espace de l’utilisateur déjà connecté', async () => {
    seedMockSessionCookie('parent@ecole-demo-a.test')
    renderApp(['/'])

    const spaceLinks = await screen.findAllByRole('link', { name: 'Accéder à mon espace' })
    expect(spaceLinks[0]).toHaveAttribute('href', '/parent')
  })
})
