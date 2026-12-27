import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import {
  DEMO_CASHIER_PARENT,
  DEMO_DIRECTOR_TEACHER,
  DEMO_PASSWORD,
  SCHOOL_A_ID,
  SCHOOL_B_ID,
  SCHOOL_C_ID,
} from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const PALMIERS = '[DEMO] École Les Palmiers'
const HORIZON = '[DEMO] École Horizon'
const LAURIERS = '[DEMO] École Les Lauriers'
const MENU = { name: 'Navigation principale' }
const PARENT_NAV = { name: 'Navigation parent' }

const accountOf = (email: string) => mockDb.users.find((u) => u.email === email)!
const register = (post: string, school: string) => ({
  name: `Ouvrir le poste : ${post}, ${school}`,
})

async function signIn(email: string) {
  const user = userEvent.setup()
  const view = renderApp(['/login'])
  await user.type(await screen.findByLabelText('Adresse e-mail'), email)
  await user.type(screen.getByLabelText('Mot de passe'), DEMO_PASSWORD)
  await user.click(screen.getByRole('button', { name: 'Se connecter' }))
  return { user, ...view }
}

async function openDirection() {
  const view = await signIn(DEMO_DIRECTOR_TEACHER)
  await view.user.click(await screen.findByRole('button', register('Direction', PALMIERS)))
  await screen.findByRole('navigation', MENU)
  return view
}

const link = (name: string) =>
  within(screen.getByRole('navigation', MENU)).queryByRole('link', { name })

async function switchTo(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name: 'Changer de poste' }))
  const list = screen.getByRole('list', { name: 'Vos postes' })
  await user.click(await within(list).findByRole('button', { name }))
}

afterEach(async () => {
  await new Promise((resolve) => {
    indexedDB.deleteDatabase('edumanage-hors-ligne').onsuccess = resolve
  })
})

describe('Un directeur qui enseigne et tient une autre caisse', () => {
  it('voit un registre par poste, et son espace parent', async () => {
    const { container } = await signIn(DEMO_DIRECTOR_TEACHER)
    await screen.findByRole('heading', { name: 'Que voulez-vous ouvrir ?' })
    await screen.findByRole('button', register('Direction', PALMIERS))
    expect(screen.getByRole('button', register('Enseignant', PALMIERS))).toHaveTextContent(
      `${PALMIERS} · CE1, CE2`,
    )
    expect(screen.getByRole('button', register('Caisse', HORIZON))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Espace parent/ })).toHaveTextContent(/Vos enfants/)
    expect(await axe(container)).toHaveNoViolations()
  })

  it('n’a que les droits du poste ouvert, et change sans se reconnecter', async () => {
    const seen: string[] = []
    server.use(
      http.get('/api/payments/summary/', ({ request }) => {
        seen.push(`${request.headers.get('X-Space')} ${request.headers.get('X-School-Id')}`)
      }),
    )
    const { user, container } = await openDirection()
    expect(link('Paramètres')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Changer de poste' }))
    const list = screen.getByRole('list', { name: 'Vos postes' })
    expect(within(list).getByText('Ouvert')).toBeInTheDocument()
    expect(await within(list).findByText(/\d+ notes à saisir/)).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    await user.click(within(list).getByRole('button', { name: /^Enseignant/ }))
    await waitFor(() => expect(link('Mes classes')).toBeInTheDocument())
    expect(link('Paramètres')).not.toBeInTheDocument()
    expect(link('Finance')).not.toBeInTheDocument()

    await switchTo(user, /^Caisse/)
    await waitFor(() => expect(link('Finance')).toBeInTheDocument())
    expect(link('Notes')).not.toBeInTheDocument()
    await screen.findByRole('heading', { name: 'Centre financier' })
    expect(screen.queryByText('Accès non autorisé')).not.toBeInTheDocument()
    await waitFor(() => expect(seen).toContain(`CASHIER ${SCHOOL_B_ID}`))
    expect(new Set(seen)).toEqual(new Set([`CASHIER ${SCHOOL_B_ID}`]))
  })

  it('retrouve son dernier poste en revenant de l’espace parent, et au rechargement', async () => {
    const { user, unmount } = await openDirection()
    await switchTo(user, /^Caisse/)
    await waitFor(() => expect(link('Finance')).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /^Parent/ }))
    await screen.findByRole('navigation', PARENT_NAV)
    await user.click(screen.getByRole('button', { name: /^Travail/ }))
    await screen.findByRole('navigation', MENU)
    expect(screen.getByText('Votre poste').parentElement).toHaveTextContent(`Caisse${HORIZON}`)
    unmount()

    seedMockSessionCookie(DEMO_DIRECTOR_TEACHER)
    renderApp(['/finance'])
    await screen.findByRole('navigation', MENU)
    expect(screen.getByText('Votre poste').parentElement).toHaveTextContent(`Caisse${HORIZON}`)
  })

  it('accepte un nouveau poste, qui ne s’ouvre pas sans son accord', async () => {
    const { user } = await openDirection()
    await user.click(await screen.findByRole('link', { name: 'Voir les demandes en attente' }))
    const slip = await screen.findByRole('region', { name: `Demande de ${LAURIERS}` })
    expect(slip).toHaveTextContent(`${LAURIERS} vous propose le poste : Caisse.`)
    expect(screen.queryByRole('button', register('Caisse', LAURIERS))).not.toBeInTheDocument()

    await user.click(within(slip).getByRole('button', { name: 'Accepter' }))
    await user.click(await screen.findByRole('button', register('Caisse', LAURIERS)))
    await screen.findByRole('heading', { name: 'Centre financier' })
  })

  it('revient au choix quand l’école retire le poste ouvert', async () => {
    const { user, queryClient } = await openDirection()
    await switchTo(user, /^Caisse/)
    await waitFor(() => expect(link('Finance')).toBeInTheDocument())
    mockDb.staffAccesses.length = 0
    await queryClient.invalidateQueries({ queryKey: ['spaces'] })
    await screen.findByRole('button', register('Direction', PALMIERS))
    expect(screen.queryByRole('button', register('Caisse', HORIZON))).not.toBeInTheDocument()
  })

  it('valide ses propres notes, et le journal le mentionne', async () => {
    const { user } = await openDirection()
    const classroom = mockDb.classrooms.find((c) => c.school === SCHOOL_A_ID && c.name === 'CE1')!
    const sequence = mockDb.sequences.find((s) => s.school === SCHOOL_A_ID && s.number === 5)!
    await user.click(link('Notes')!)
    await user.click(await screen.findByRole('tab', { name: /valid/i }))
    await user.selectOptions(await screen.findByLabelText(/Séquence/), sequence.id)
    const row = await screen.findByRole('button', { name: /CE1 — Séq. 5/ })
    expect(row).toHaveTextContent('Vos propres notes')
    await user.click(row)
    await screen.findByText(/Vous pouvez valider vos propres notes/)
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await screen.findByText('Paul Essomba a validé aussi ses propres notes.')
    const workflow = mockDb.gradeWorkflows.find(
      (w) => w.classroom === classroom.id && w.sequence === sequence.id,
    )!
    expect(workflow.status).toBe('VALIDATED')
  })
})

describe('Une personne à la caisse, parent dans la même école', () => {
  const childOf = (email: string) => {
    const guardian = mockDb.guardians.find((g) => g.user === accountOf(email).id)!
    return mockDb.studentGuardians.find((sg) => sg.guardian === guardian.id)!.student
  }

  it('consulte le dossier de son enfant sans pouvoir encaisser', async () => {
    const child = childOf(DEMO_CASHIER_PARENT)
    const { user, unmount } = await signIn(DEMO_CASHIER_PARENT)
    await user.click(await screen.findByRole('button', register('Caisse', PALMIERS)))
    await screen.findByRole('navigation', MENU)
    expect(screen.queryByRole('button', { name: 'Changer de poste' })).not.toBeInTheDocument()
    unmount()

    seedMockSessionCookie(DEMO_CASHIER_PARENT)
    const { container } = renderApp([`/finance?tab=pensions&student=${child}`])
    await screen.findByRole('region', { name: 'La direction encaisse pour votre enfant' })
    expect(
      screen.queryByRole('button', { name: 'Enregistrer un paiement' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Encaisser' })).not.toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    await user.click(screen.getByRole('button', { name: 'Voir son dossier dans l’espace parent' }))
    // Première visite de ce compte dans l'espace parent
    await user.click(await screen.findByRole('checkbox', { name: /j’accepte les conditions/ }))
    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByRole('navigation', PARENT_NAV)
  })

  it('est refusée par l’API si elle tente quand même', async () => {
    const response = await fetch('/api/payments/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer mock-access-::${accountOf(DEMO_CASHIER_PARENT).id}::1`,
        'X-Space': 'CASHIER',
        'Idempotency-Key': 'essai',
      },
      body: JSON.stringify({ student: childOf(DEMO_CASHIER_PARENT), amount: 5000 }),
    })
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ code: 'own_child_payment' })
  })

  it('encaisse pour les autres élèves', async () => {
    const child = childOf(DEMO_CASHIER_PARENT)
    const other = mockDb.enrollments.find(
      (e) => e.school === SCHOOL_A_ID && e.student !== child && e.academic_year,
    )!.student
    const response = await fetch(`/api/payments/students/${other}/status/`, {
      headers: {
        Authorization: `Bearer mock-access-::${accountOf(DEMO_CASHIER_PARENT).id}::1`,
        'X-Space': 'CASHIER',
      },
    })
    expect(await response.json()).toMatchObject({ reserved_to_direction: false })
  })
})

describe('La direction propose un poste', () => {
  const asDirector = (email = 'admin@ecole-demo-a.test') => ({
    Authorization: `Bearer mock-access-::${accountOf(email).id}::1`,
    'Content-Type': 'application/json',
  })
  const propose = (email: string) =>
    fetch('/api/users/', {
      method: 'POST',
      headers: asDirector(),
      body: JSON.stringify({ email, first_name: 'Awa', last_name: 'Ndi', role: 'CASHIER' }),
    })

  it('à une personne qui a déjà un compte, sans apprendre qu’il existe', async () => {
    const known = await (await propose('admin@ecole-demo-b.test')).json()
    const unknown = await (await propose('personne@exemple.test')).json()
    expect(Object.keys(known).sort()).toEqual(Object.keys(unknown).sort())
    expect(known).toMatchObject({ first_name: 'Awa', role: 'CASHIER', invitation_sent: true })
    expect(accountOf('admin@ecole-demo-b.test').first_name).toBe('Claire')

    const { user } = await signIn('admin@ecole-demo-b.test')
    const slip = await screen.findByRole('region', { name: `Demande de ${PALMIERS}` })
    await user.click(within(slip).getByRole('button', { name: 'Accepter' }))
    await screen.findByRole('button', register('Caisse', PALMIERS))
    expect(screen.getByRole('button', register('Direction', HORIZON))).toBeInTheDocument()
  })

  it('ne voit que les rôles donnés par son école, et ne coupe que ceux-là', async () => {
    const director = accountOf(DEMO_DIRECTOR_TEACHER)
    const list = async (email: string) => {
      const response = await fetch('/api/users/?page_size=100', { headers: asDirector(email) })
      const { results } = (await response.json()) as { results: { id: string; roles: string[] }[] }
      return results.find((u) => u.id === director.id)?.roles
    }
    expect(await list('admin@ecole-demo-a.test')).toEqual(['SCHOOL_ADMIN', 'TEACHER', 'PARENT'])
    expect(await list('admin@ecole-demo-b.test')).toEqual(['CASHIER', 'PARENT'])

    const cut = await fetch(`/api/users/${director.id}/deactivate/`, {
      method: 'POST',
      headers: asDirector('admin@ecole-demo-b.test'),
    })
    expect(await cut.json()).toMatchObject({ is_active: false })
    await signIn(DEMO_DIRECTOR_TEACHER)
    await screen.findByRole('button', register('Direction', PALMIERS))
    expect(screen.queryByRole('button', register('Caisse', HORIZON))).not.toBeInTheDocument()
    expect(mockDb.staffRequests.some((r) => r.school === SCHOOL_C_ID)).toBe(true)
  })
})

it.each([
  ['admin@ecole-demo-a.test', 'Paramètres'],
  ['caisse@ecole-demo-a.test', 'Finance'],
])('ne change rien pour %s, qui n’a qu’un rôle', async (email, item) => {
  await signIn(email)
  await screen.findByRole('navigation', MENU)
  expect(link(item)).toBeInTheDocument()
  expect(screen.queryByText('Votre poste')).not.toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Vos espaces' })).not.toBeInTheDocument()
})
