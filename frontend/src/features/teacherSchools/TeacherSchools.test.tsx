import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { DEMO_PASSWORD, DEMO_TEACHER_TWO_SCHOOLS, SCHOOL_A_ID, SCHOOL_B_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { purgeOfflineData, saveGrid, type OfflineGrid } from '../offline/db'
import { syncPending } from '../offline/sync'

const HORIZON = '[DEMO] École Horizon'
const PALMIERS = '[DEMO] École Les Palmiers'
const LAURIERS = '[DEMO] École Les Lauriers'
const QUESTION = 'Dans quelle école travaillez-vous maintenant ?'

const account = () => mockDb.users.find((u) => u.email === DEMO_TEACHER_TWO_SCHOOLS)!
const recordIn = (school: string) =>
  mockDb.teachers.find((t) => t.user === account().id && t.school === school)!
const requests = () => mockDb.teacherLinkRequests.filter((r) => r.teacher_user === account().id)

async function signIn(email = DEMO_TEACHER_TWO_SCHOOLS) {
  const user = userEvent.setup()
  const view = renderApp(['/login'])
  await user.type(await screen.findByLabelText('Adresse e-mail'), email)
  await user.type(screen.getByLabelText('Mot de passe'), DEMO_PASSWORD)
  await user.click(screen.getByRole('button', { name: 'Se connecter' }))
  return { user, ...view }
}

async function open(school: string) {
  const view = await signIn()
  await view.user.click(
    await screen.findByRole('button', { name: `Ouvrir le registre : ${school}` }),
  )
  await screen.findByRole('navigation', { name: 'Navigation principale' })
  return view
}

/** Une note de CM1 saisie à Horizon et pas encore envoyée. */
function horizonGrid(): OfflineGrid {
  const subject = mockDb.subjects.find((s) => s.teacher === recordIn(SCHOOL_B_ID).id)!
  const sequence = mockDb.sequences.find((s) => s.school === SCHOOL_B_ID && s.number === 6)!
  const student = mockDb.enrollments.find((e) => e.classroom === subject.classroom)!.student
  const { id, name, currency, timezone } = mockDb.schools.find((s) => s.id === SCHOOL_B_ID)!
  return {
    key: `${account().id}:${subject.id}:${sequence.id}`,
    owner: account().id,
    school: { id, name, currency, timezone },
    subject: { id: subject.id, name: subject.name, coefficient: 1 },
    classroom_name: 'CM1',
    sequence: { id: sequence.id, number: 6 },
    rows: [{ student, name: 'Élève', matricule: 'X', value: null, updated_at: null }],
    edits: { [student]: { value: 13, base_updated_at: null } },
    conflicts: [],
    batch: null,
    expires_at: Date.now() + 60_000,
  }
}

afterEach(async () => {
  await purgeOfflineData(account().id)
  // La dernière école reste après la déconnexion : chaque test repart d'un appareil neuf
  await new Promise((resolve) => {
    indexedDB.deleteDatabase('edumanage-hors-ligne').onsuccess = resolve
  })
})

describe('Un enseignant, plusieurs écoles', () => {
  it('demande l’école après la connexion, puis ne montre que ses classes', async () => {
    const { user, container } = await signIn()
    await screen.findByRole('heading', { name: QUESTION })
    const registers = await screen.findByRole('list', { name: 'Vos écoles' })
    expect(await within(registers).findByText('Vos classes : CE1, CE2')).toBeInTheDocument()
    expect(within(registers).getByText('Votre classe : CM1')).toBeInTheDocument()
    expect(screen.queryByText('Dernière école ouverte')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    await user.click(screen.getByRole('button', { name: `Ouvrir le registre : ${HORIZON}` }))
    await user.click(await screen.findByRole('link', { name: 'Mes classes' }))
    await screen.findByRole('heading', { name: 'CM1' })
    expect(screen.queryByText('CE1')).not.toBeInTheDocument()
  })

  it('change d’école depuis le menu, sans mélanger les classes', async () => {
    const { user, container } = await open(PALMIERS)
    await user.click(await screen.findByRole('link', { name: 'Mes classes' }))
    await screen.findByRole('heading', { name: 'CE1' })

    const toggle = screen.getByRole('button', { name: 'Changer d’école' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(await axe(container)).toHaveNoViolations()
    await user.click(
      within(screen.getByRole('list', { name: 'Vos écoles' })).getByRole('button', {
        name: HORIZON,
      }),
    )
    await user.click(await screen.findByRole('link', { name: 'Mes classes' }))
    await screen.findByRole('heading', { name: 'CM1' })
    expect(screen.queryByText('CE1')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Vos écoles' })).not.toBeInTheDocument()
  })

  it('garde l’école ouverte quand la page est rechargée', async () => {
    const { unmount } = await open(HORIZON)
    unmount()
    seedMockSessionCookie(DEMO_TEACHER_TWO_SCHOOLS)
    renderApp(['/my-classes'])
    await screen.findByRole('heading', { name: 'CM1' })
    expect(screen.queryByRole('heading', { name: QUESTION })).not.toBeInTheDocument()
  })

  it('signale la dernière école ouverte à la connexion suivante', async () => {
    const { user, unmount } = await open(HORIZON)
    await user.click(screen.getByRole('button', { name: 'Déconnexion' }))
    await screen.findByRole('button', { name: 'Se connecter' })
    unmount()
    await signIn()
    const badge = await screen.findByText('Dernière école ouverte')
    expect(badge.closest('button')).toHaveAccessibleName(`Ouvrir le registre : ${HORIZON}`)
  })

  it('ouvre une nouvelle école seulement après l’accord de l’enseignant', async () => {
    const { user } = await signIn()
    const slip = await screen.findByRole('region', { name: `Demande de ${LAURIERS}` })
    const register = { name: `Ouvrir le registre : ${LAURIERS}` }
    expect(screen.queryByRole('button', register)).not.toBeInTheDocument()

    await user.click(within(slip).getByRole('button', { name: 'Accepter' }))
    await screen.findByRole('button', register)
    expect(screen.getByText(/Vous avez rejoint/)).toBeInTheDocument()
  })

  it('demande une confirmation avant de refuser une école', async () => {
    const { user } = await open(PALMIERS)
    await user.click(await screen.findByRole('link', { name: 'Voir les demandes en attente' }))
    const slip = await screen.findByRole('region', { name: `Demande de ${LAURIERS}` })
    await user.click(within(slip).getByRole('button', { name: 'Je n’y travaille pas' }))
    expect(requests()).toHaveLength(1)
    await user.click(within(slip).getByRole('button', { name: 'Oui, refuser' }))
    await screen.findByText(`La demande de ${LAURIERS} est refusée.`)
    expect(requests()).toHaveLength(0)
  })

  it('revient au choix quand l’école ouverte retire l’accès, sans toucher aux autres', async () => {
    const { unmount } = await open(HORIZON)
    unmount()
    recordIn(SCHOOL_B_ID).is_active = false
    seedMockSessionCookie(DEMO_TEACHER_TWO_SCHOOLS)
    renderApp(['/my-classes'])
    await screen.findByRole('heading', { name: QUESTION })
    await screen.findByRole('button', { name: `Ouvrir le registre : ${PALMIERS}` })
    expect(
      screen.queryByRole('button', { name: `Ouvrir le registre : ${HORIZON}` }),
    ).not.toBeInTheDocument()
  })

  it('explique la situation à qui n’a plus aucune école', async () => {
    recordIn(SCHOOL_A_ID).is_active = false
    recordIn(SCHOOL_B_ID).is_active = false
    mockDb.teacherLinkRequests.length = 0
    await signIn()
    await screen.findByText(/Aucune école ne vous donne accès/)
  })

  it('ne change rien pour un enseignant d’une seule école', async () => {
    await signIn('enseignant.cp1.fr@ecole-demo-a.test')
    await screen.findByRole('navigation', { name: 'Navigation principale' })
    expect(screen.queryByText('Vous travaillez à')).not.toBeInTheDocument()
  })

  it('envoie les notes gardées sur l’appareil à leur école, même si une autre est ouverte', async () => {
    const grid = horizonGrid()
    const seen: (string | null)[] = []
    server.use(
      http.put('/api/grades/grid/', ({ request }) => {
        seen.push(request.headers.get('X-School-Id'))
      }),
    )
    const { user } = await open(PALMIERS)
    // Pas encore d'envoi : la prochaine tentative est repoussée
    await saveGrid({
      ...grid,
      batch: {
        idempotency_key: 'k',
        edits: grid.edits,
        attempts: 1,
        next_attempt_at: Date.now() + 60_000,
      },
    })
    await syncPending(account().id, { force: true })
    expect(seen.length).toBeGreaterThan(0)
    expect(new Set(seen)).toEqual(new Set([SCHOOL_B_ID]))
    const saved = mockDb.grades.find(
      (g) => g.subject === grid.subject.id && g.sequence === grid.sequence.id,
    )
    expect(saved).toMatchObject({ school: SCHOOL_B_ID, value: 13 })
    await user.click(screen.getByRole('button', { name: 'Changer d’école' }))
    await waitFor(() => expect(screen.queryByText(/à envoyer/)).not.toBeInTheDocument())
  })
})
