import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App, { AppRoutes } from './App'
import { MockAuthProvider } from './auth'
import { getVisibleNavItems } from './config/navigation'
import { DEMO_PERMISSIONS_BY_ROLE } from './auth/permissions'

describe('App & navigation par rôle', () => {
  it('redirige vers /login et affiche l’interface en français', () => {
    render(<App />)

    expect(screen.getByText('EduManage')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(screen.getByLabelText('Adresse e-mail')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Se connecter' })).toBeInTheDocument()
  })

  it('permet la connexion démo en tant qu’administrateur et affiche la navigation adaptée', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: "Administrateur d'école" }))

    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByText('Tableau de bord')).toBeInTheDocument()
    expect(within(nav).getByText('Classes')).toBeInTheDocument()
    expect(within(nav).getByText('Paramètres')).toBeInTheDocument()
    expect(within(nav).queryByText('Écoles')).not.toBeInTheDocument()
  })

  it('affiche ParentLayout avec les 5 onglets mobiles pour le rôle PARENT', () => {
    render(
      <MemoryRouter initialEntries={['/parent']}>
        <MockAuthProvider initialRole="PARENT">
          <AppRoutes />
        </MockAuthProvider>
      </MemoryRouter>,
    )

    const parentNav = screen.getByRole('navigation', { name: 'Navigation parent' })
    expect(within(parentNav).getByText('Accueil')).toBeInTheDocument()
    expect(within(parentNav).getByText('Résultats')).toBeInTheDocument()
    expect(within(parentNav).getByText('Assistance')).toBeInTheDocument()
    expect(within(parentNav).getByText('Notifications')).toBeInTheDocument()
    expect(within(parentNav).getByText('Profil')).toBeInTheDocument()
  })

  it('refuse l’accès aux paramètres pour un enseignant', () => {
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <MockAuthProvider initialRole="TEACHER">
          <AppRoutes />
        </MockAuthProvider>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Accès non autorisé' })).toBeInTheDocument()
  })

  it('filtre correctement les menus selon le rôle et la matrice de permissions', () => {
    const teacherItems = getVisibleNavItems('TEACHER', DEMO_PERMISSIONS_BY_ROLE.TEACHER).map(
      (i) => i.id,
    )
    expect(teacherItems).toEqual(['dashboard', 'my-classes', 'students', 'teachers', 'grades'])

    const cashierItems = getVisibleNavItems('CASHIER', DEMO_PERMISSIONS_BY_ROLE.CASHIER).map(
      (i) => i.id,
    )
    expect(cashierItems).toEqual(['finance'])
  })
})
