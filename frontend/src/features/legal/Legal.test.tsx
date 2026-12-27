import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { LEGAL_PAGES } from './pages'

const TITLES = ['Politique de confidentialité', 'Cookies', 'Conditions d’utilisation', 'Mentions légales']
const NOTICE = 'edumanage_cookies_lu'
const forgetNotice = () => {
  document.cookie = `${NOTICE}=; Max-Age=0; Path=/`
}

describe('Documents légaux', () => {
  it('s’ouvrent sans compte, avec un sommaire qui mène à chaque partie', async () => {
    for (const [index, { to }] of LEGAL_PAGES.entries()) {
      const { container, unmount } = renderApp([to])
      await screen.findByRole('heading', { level: 1, name: TITLES[index] })
      const summary = within(screen.getByRole('navigation', { name: 'Sommaire' }))
      for (const link of summary.getAllByRole('link')) {
        expect(container.querySelector(link.getAttribute('href')!)).not.toBeNull()
      }
      expect(await axe(container)).toHaveNoViolations()
      unmount()
    }
  })

  it('marquent ce qui manque, puis affichent ce que l’éditeur a renseigné', async () => {
    const { unmount } = renderApp(['/mentions-legales'])
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getAllByText('[À COMPLÉTER]').length).toBeGreaterThan(5)
    // Une information facultative vide n'est pas signalée
    expect(screen.queryByText('Numéro RCCM')).not.toBeInTheDocument()
    unmount()

    Object.assign(mockDb.publisher, { name: 'Éditions Test', contact_email: 'nous@test.cm' })
    renderApp(['/mentions-legales'])
    expect(await screen.findByText('Éditions Test')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'nous@test.cm' })[0]).toHaveAttribute(
      'href',
      'mailto:nous@test.cm',
    )
  })
})

describe('Message sur les cookies', () => {
  beforeEach(forgetNotice)
  afterEach(forgetNotice)

  it('informe une fois, sans rien demander à accepter ou refuser', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp(['/login'])
    const notice = await screen.findByRole('complementary', { name: 'Cookies' })
    expect(within(notice).getByRole('link', { name: 'En savoir plus' })).toHaveAttribute(
      'href',
      '/cookies',
    )
    expect(within(notice).queryByRole('button', { name: /refuser|accepter/i })).toBeNull()
    expect(document.cookie).not.toContain(NOTICE)

    await user.click(within(notice).getByRole('button', { name: 'J’ai compris' }))
    expect(screen.queryByRole('complementary', { name: 'Cookies' })).not.toBeInTheDocument()
    unmount()

    renderApp(['/login'])
    await screen.findByRole('heading', { name: 'Connexion' })
    expect(screen.queryByRole('complementary', { name: 'Cookies' })).not.toBeInTheDocument()
  })
})

describe('Éditeur du site', () => {
  it('se remplit par le super administrateur, sans choisir d’école', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('superadmin@edumanage.test')
    const { container } = renderApp(['/settings?tab=publisher'])

    expect(await screen.findByText(/^7 informations manquent/)).toBeInTheDocument()
    const save = screen.getByRole('button', { name: 'Enregistrer' })
    expect(save).toBeDisabled()
    expect(await axe(container)).toHaveNoViolations()

    await user.type(screen.getByLabelText('Nom ou raison sociale'), 'Éditions Test')
    const preview = screen.getByRole('region', { name: 'Aperçu des mentions légales' })
    expect(within(preview).getByText('Éditions Test')).toBeInTheDocument()

    await user.type(screen.getByLabelText('E-mail de contact'), 'pas-une-adresse')
    await user.click(save)
    expect(await screen.findByText('Adresse e-mail invalide.')).toBeInTheDocument()
    expect(mockDb.publisher.name).toBe('')

    await user.clear(screen.getByLabelText('E-mail de contact'))
    await user.click(save)
    expect(await screen.findByText('Informations enregistrées.')).toBeInTheDocument()
    expect(screen.getByText(/^6 informations manquent/)).toBeInTheDocument()
    expect(mockDb.publisher.name).toBe('Éditions Test')
  })

  it('reste invisible et interdit à la direction d’une école', async () => {
    seedMockSessionCookie('admin@ecole-demo-a.test')
    renderApp(['/settings?tab=publisher'])
    await screen.findByRole('tab', { name: 'Établissement' })
    expect(screen.queryByRole('tab', { name: 'Éditeur du site' })).not.toBeInTheDocument()

    const admin = mockDb.users.find((u) => u.email === 'admin@ecole-demo-a.test')!
    const response = await fetch('/api/publisher/', {
      method: 'PATCH',
      headers: { Authorization: `Bearer mock-access-::${admin.id}::1` },
      body: JSON.stringify({ name: 'Pirate' }),
    })
    expect(response.status).toBe(403)
    await waitFor(() => expect(mockDb.publisher.name).toBe(''))
  })
})
