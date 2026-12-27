import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { childrenOf } from '../../mocks/legal'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const PARENT = 'parent@ecole-demo-a.test'
const PARENT_NAV = { name: 'Navigation parent' }
const parent = () => mockDb.users.find((u) => u.email === PARENT)!
const consentOf = () => mockDb.parentConsents.get(parent().id)

describe('Première connexion d’un parent', () => {
  it('demande les conditions, laisse le choix de la photo, puis ouvre l’espace', async () => {
    const user = userEvent.setup()
    mockDb.parentConsents.delete(parent().id)
    seedMockSessionCookie(PARENT)
    const { container } = renderApp(['/parent'])

    await screen.findByRole('heading', { name: 'Avant de commencer' })
    expect(screen.queryByRole('navigation', PARENT_NAV)).not.toBeInTheDocument()
    const next = screen.getByRole('button', { name: 'Continuer' })
    const terms = screen.getByRole('checkbox', { name: /j’accepte les conditions/ })
    // Rien n'est coché d'avance
    expect(next).toBeDisabled()
    expect(terms).not.toBeChecked()
    screen.getAllByRole('radio').forEach((radio) => expect(radio).not.toBeChecked())
    expect(await axe(container)).toHaveNoViolations()

    await user.click(terms)
    await user.click(next)
    expect(await screen.findByRole('navigation', PARENT_NAV)).toBeInTheDocument()
    expect(consentOf()).toMatchObject({ accepted_version: '1', photo_consents: {} })
  })

  it('redemande l’accord quand les conditions ont changé, en gardant le choix de la photo', async () => {
    const [child] = childrenOf(parent().id)
    mockDb.parentConsents.set(parent().id, {
      accepted_version: '0',
      accepted_at: '2025-01-01T08:00:00Z',
      photo_consents: { [child!]: 'REFUSED' },
    })
    seedMockSessionCookie(PARENT)
    renderApp(['/parent/results'])
    await screen.findByRole('heading', { name: 'Avant de commencer' })
    const refusals = screen.getAllByRole<HTMLInputElement>('radio', { name: 'Je ne l’autorise pas' })
    expect(refusals.filter((radio) => radio.checked)).toHaveLength(1)
  })

  it('n’enferme pas le parent dehors si la lecture échoue', async () => {
    server.use(
      http.get('/api/parent/consents/', () => HttpResponse.json({}, { status: 500 })),
    )
    seedMockSessionCookie(PARENT)
    renderApp(['/parent'])
    expect(await screen.findByRole('navigation', PARENT_NAV)).toBeInTheDocument()
  })
})

describe('Photo refusée', () => {
  it('ne vaut que pour l’enfant choisi : sa photo est supprimée et l’école ne peut plus en ajouter', async () => {
    const user = userEvent.setup()
    const [child, sibling] = mockDb.students.filter((s) => childrenOf(parent().id).has(s.id))
    if (!child || !sibling) throw new Error('Il faut un parent de deux enfants.')
    child.photo_url = sibling.photo_url = 'data:image/png;base64,AA=='
    seedMockSessionCookie(PARENT)
    const { unmount } = renderApp(['/parent/profile'])

    await user.click(
      within(await screen.findByRole('group', { name: child.first_name })).getByRole('radio', {
        name: 'Je ne l’autorise pas',
      }),
    )
    expect(await screen.findByText('Choix enregistré.')).toBeInTheDocument()
    await waitFor(() => expect(child.photo_url).toBeNull())
    expect(consentOf()?.photo_consents).toMatchObject({
      [child.id]: 'REFUSED',
      [sibling.id]: 'ALLOWED',
    })
    expect(sibling.photo_url).not.toBeNull()
    unmount()

    seedMockSessionCookie('admin@ecole-demo-a.test')
    renderApp([`/students/${child.id}`])
    await user.click(await screen.findByRole('button', { name: 'Mettre à jour la photo' }))
    expect(await screen.findByText('Photo refusée par un parent')).toBeInTheDocument()
    expect(screen.queryByText(/Déposez une image/)).not.toBeInTheDocument()

    const admin = mockDb.users.find((u) => u.email === 'admin@ecole-demo-a.test')!
    const response = await fetch(`/api/students/${child.id}/photo/`, {
      method: 'POST',
      headers: { Authorization: `Bearer mock-access-::${admin.id}::1` },
    })
    expect(response.status).toBe(409)
  })
})
