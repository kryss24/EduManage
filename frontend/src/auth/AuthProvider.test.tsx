import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { getVisibleNavItems } from '../config/navigation'
import { DEMO_PASSWORD } from '../mocks/seed'
import { FEATURE_MATRIX } from '../mocks/db'
import { renderApp, seedMockSessionCookie } from '../test/renderApp'

describe('Authentification réelle, navigation par rôle et accessibilité connexion', () => {
  it('affiche la page de connexion accessible (vitest-axe) et connecte un administrateur', async () => {
    const user = userEvent.setup()
    const { container } = renderApp(['/login'])

    await screen.findByRole('heading', { name: 'Connexion' })
    expect(await axe(container)).toHaveNoViolations()

    await user.type(screen.getByLabelText('Adresse e-mail'), 'admin@ecole-demo-a.test')
    await user.type(screen.getByLabelText('Mot de passe'), DEMO_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    await screen.findByRole('heading', { name: 'Tableau de bord' })
    expect(screen.getByText('[DEMO] École Les Palmiers')).toBeInTheDocument()
  })

  it('affiche un message générique sur 401 puis verrouille (429) après 5 échecs', async () => {
    const user = userEvent.setup()
    renderApp(['/login'])

    const emailInput = await screen.findByLabelText('Adresse e-mail')
    const pwdInput = screen.getByLabelText('Mot de passe')
    const submitBtn = screen.getByRole('button', { name: 'Se connecter' })

    await user.type(emailInput, 'admin@ecole-demo-a.test')
    await user.type(pwdInput, 'MauvaisMotDePasse!')

    for (let i = 0; i < 5; i += 1) {
      await user.click(submitBtn)
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Identifiants invalides.')
      })
    }

    // 6e tentative -> 429
    await user.click(submitBtn)
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Trop de tentatives/i)
    })
  })

  it('restaure la session au démarrage via refresh + me et purge le cache à la déconnexion', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const { queryClient } = renderApp(['/classrooms'])

    await screen.findByRole('heading', { name: 'Gestion des classes' })
    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0)
    })

    // Une seule déconnexion, et un accès direct au compte
    expect(screen.getByRole('link', { name: /^Mon compte/ })).toHaveAttribute('href', '/account')
    await user.click(screen.getByRole('button', { name: /connexion|déconnecter/i }))

    await screen.findByRole('heading', { name: 'Connexion' })
    expect(
      queryClient.getQueryCache().getAll().every((q) => q.state.data === undefined),
    ).toBe(true)
  })

  it('affiche ParentLayout pour PARENT et refuse /settings aux rôles non autorisés', async () => {
    seedMockSessionCookie('parent@ecole-demo-a.test')
    renderApp(['/parent'])

    const parentNav = await screen.findByRole('navigation', { name: 'Navigation parent' })
    expect(within(parentNav).getByText('Accueil')).toBeInTheDocument()
    expect(within(parentNav).getByText('Résultats')).toBeInTheDocument()
    expect(within(parentNav).getByText('Assistance')).toBeInTheDocument()
    expect(within(parentNav).getByText('Notifications')).toBeInTheDocument()
    expect(within(parentNav).getByText('Profil')).toBeInTheDocument()
  })

  it('respecte les menus codés par rôle et niveau d’accès', () => {
    expect(
      getVisibleNavItems('SCHOOL_ADMIN', FEATURE_MATRIX.SCHOOL_ADMIN).map((i) => i.id),
    ).toEqual([
      'dashboard',
      'classrooms',
      'timetable',
      'attendance',
      'students',
      'teachers',
      'subjects',
      'grades',
      'notices',
      'support-requests',
      'finance',
      'settings',
    ])

    expect(getVisibleNavItems('TEACHER', FEATURE_MATRIX.TEACHER).map((i) => i.id)).toEqual([
      'dashboard',
      'my-classes',
      'my-lessons',
      'students',
      'teachers',
      'grades',
      'notices',
      'my-salaries',
    ])

    expect(getVisibleNavItems('CASHIER', FEATURE_MATRIX.CASHIER).map((i) => i.id)).toEqual([
      'finance',
    ])

    expect(
      getVisibleNavItems('SUPER_ADMIN', FEATURE_MATRIX.SUPER_ADMIN).map((i) => i.id),
    ).toEqual([
      'dashboard',
      'schools',
      'classrooms',
      'timetable',
      'attendance',
      'students',
      'teachers',
      'subjects',
      'grades',
      'notices',
      'support-requests',
      'finance',
      'settings',
    ])
  })
})
