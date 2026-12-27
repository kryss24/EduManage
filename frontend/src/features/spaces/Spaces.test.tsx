import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { DEMO_PARENT_TEACHER, DEMO_PASSWORD, SCHOOL_A_ID, SCHOOL_C_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { purgeOfflineData, saveGrid } from '../offline/db'
import { syncPending } from '../offline/sync'

const QUESTION = 'Que voulez-vous ouvrir ?'
const LAURIERS = '[DEMO] École Les Lauriers'
const PARENT_BOOK = { name: 'Ouvrir le carnet : Espace parent' }
const PALMIERS = '[DEMO] École Les Palmiers'
const TEACHER_BOOK = { name: `Ouvrir le poste : Enseignant, ${PALMIERS}` }
const LAURIERS_BOOK = { name: `Ouvrir le poste : Enseignant, ${LAURIERS}` }
const PARENT_NAV = { name: 'Navigation parent' }
const TEACHER_NAV = { name: 'Navigation principale' }

const account = () => mockDb.users.find((u) => u.email === DEMO_PARENT_TEACHER)!
const teacherRecord = () =>
  mockDb.teachers.find((t) => t.user === account().id && t.school === SCHOOL_A_ID)!

async function signIn(email = DEMO_PARENT_TEACHER) {
  const user = userEvent.setup()
  const view = renderApp(['/login'])
  await user.type(await screen.findByLabelText('Adresse e-mail'), email)
  await user.type(screen.getByLabelText('Mot de passe'), DEMO_PASSWORD)
  await user.click(screen.getByRole('button', { name: 'Se connecter' }))
  return { user, ...view }
}

/** Les demandes sont déjà sur la page de choix : l'unique école s'ouvre toute seule. */
async function openTeacher() {
  const view = await signIn()
  await view.user.click(await screen.findByRole('button', TEACHER_BOOK))
  await screen.findByRole('navigation', TEACHER_NAV)
  return view
}

const tab = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Vos espaces' })).getByRole('button', { name })

/** Une note de CM1 saisie aux Palmiers et pas encore envoyée. */
async function keepGradeOnDevice() {
  const subject = mockDb.subjects.find((s) => s.teacher === teacherRecord().id)!
  const sequence = mockDb.sequences.find((s) => s.school === SCHOOL_A_ID && s.number === 6)!
  const student = mockDb.enrollments.find((e) => e.classroom === subject.classroom)!.student
  const { id, name, currency, timezone } = mockDb.schools.find((s) => s.id === SCHOOL_A_ID)!
  const edits = { [student]: { value: 13, base_updated_at: null } }
  await saveGrid({
    key: `${account().id}:${subject.id}:${sequence.id}`,
    owner: account().id,
    school: { id, name, currency, timezone },
    subject: { id: subject.id, name: subject.name, coefficient: 1 },
    classroom_name: 'CM1',
    sequence: { id: sequence.id, number: 6 },
    rows: [{ student, name: 'Élève', matricule: 'X', value: null, updated_at: null }],
    edits,
    conflicts: [],
    // Pas encore d'envoi : la prochaine tentative est repoussée
    batch: { idempotency_key: 'k', edits, attempts: 1, next_attempt_at: Date.now() + 60_000 },
    expires_at: Date.now() + 60_000,
  })
}

afterEach(async () => {
  await purgeOfflineData(account().id)
  await new Promise((resolve) => {
    indexedDB.deleteDatabase('edumanage-hors-ligne').onsuccess = resolve
  })
})

describe('Un parent qui enseigne', () => {
  it('choisit son espace après la connexion', async () => {
    const { user, container } = await signIn()
    await screen.findByRole('heading', { name: QUESTION })
    const parent = await screen.findByRole('button', PARENT_BOOK)
    expect(parent).toHaveTextContent(/Vos enfants : .+, CE1 et .+, CP1/)
    expect(parent).toHaveTextContent('Une notification non lue')
    expect(screen.getByRole('button', TEACHER_BOOK)).toHaveTextContent(`${PALMIERS} · CM1, CM2`)
    expect(screen.queryByText(/^Dernier/)).not.toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    await user.click(parent)
    await screen.findByRole('navigation', PARENT_NAV)
    expect(screen.queryByRole('navigation', TEACHER_NAV)).not.toBeInTheDocument()
  })

  it('passe d’un espace à l’autre sans se reconnecter', async () => {
    const { user, container } = await openTeacher()
    expect(screen.getByText('Votre poste')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Changer de poste' })).not.toBeInTheDocument()
    await waitFor(() => expect(tab(/Parent/)).toHaveTextContent('1 non lu'))
    expect(await axe(container)).toHaveNoViolations()

    await user.click(tab(/Parent/))
    await screen.findByRole('navigation', PARENT_NAV)
    expect(await axe(container)).toHaveNoViolations()
    await user.click(tab(/Travail/))
    await screen.findByRole('navigation', TEACHER_NAV)
  })

  it('envoie à l’API l’espace ouvert, et seulement ses droits', async () => {
    const seen: (string | null)[] = []
    server.use(
      http.get('/api/parent/children/', ({ request }) => {
        seen.push(request.headers.get('X-Space'), request.headers.get('X-School-Id'))
      }),
    )
    const { user } = await openTeacher()
    await user.click(tab(/Parent/))
    await screen.findByRole('navigation', PARENT_NAV)
    // L'école ouverte comme enseignant ne limite pas les enfants du parent
    await waitFor(() => expect(seen.slice(0, 2)).toEqual(['PARENT', null]))
  })

  it('renvoie à l’accueil de l’espace ouvert une page de l’autre espace', async () => {
    const { unmount } = await openTeacher()
    unmount()
    seedMockSessionCookie(DEMO_PARENT_TEACHER)
    renderApp(['/parent/results'])
    await screen.findByRole('navigation', TEACHER_NAV)
    expect(screen.queryByText('Accès non autorisé')).not.toBeInTheDocument()
  })

  it('garde l’espace au rechargement et le signale à la connexion suivante', async () => {
    const first = await signIn()
    await first.user.click(await screen.findByRole('button', PARENT_BOOK))
    await screen.findByRole('navigation', PARENT_NAV)
    first.unmount()

    seedMockSessionCookie(DEMO_PARENT_TEACHER)
    const second = renderApp(['/parent'])
    await screen.findByRole('navigation', PARENT_NAV)
    await first.user.click(screen.getByRole('button', { name: 'Déconnexion' }))
    await screen.findByRole('button', { name: 'Se connecter' })
    second.unmount()

    await signIn()
    const badge = await screen.findByText('Dernier espace ouvert')
    expect(badge.closest('button')).toHaveAccessibleName(PARENT_BOOK.name)
  })

  it('garde l’espace parent quand l’école retire l’accès enseignant', async () => {
    const { unmount } = await openTeacher()
    unmount()
    teacherRecord().is_active = false
    mockDb.teacherLinkRequests.length = 0
    seedMockSessionCookie(DEMO_PARENT_TEACHER)
    renderApp(['/dashboard'])
    await screen.findByRole('navigation', PARENT_NAV)
    expect(screen.queryByRole('group', { name: 'Vos espaces' })).not.toBeInTheDocument()
  })

  it('bascule vers l’autre espace si l’accès est retiré pendant l’utilisation', async () => {
    const { queryClient } = await openTeacher()
    teacherRecord().is_active = false
    await queryClient.invalidateQueries({ queryKey: ['spaces'] })
    await screen.findByRole('navigation', PARENT_NAV)
  })

  it('avertit avant de perdre des notes en se déconnectant de l’espace parent', async () => {
    server.use(http.put('/api/grades/grid/', () => HttpResponse.error()))
    const { user } = await openTeacher()
    await keepGradeOnDevice()
    await user.click(tab(/Parent/))
    await screen.findByRole('navigation', PARENT_NAV)
    expect(await within(tab(/Travail/)).findByText('1 à envoyer')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Voir mes grilles' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Déconnexion' }))
    await screen.findByText(/Une note est gardée sur cet appareil/)
  })

  it('envoie les notes gardées comme enseignant, même dans l’espace parent', async () => {
    const seen: (string | null)[] = []
    server.use(
      http.put('/api/grades/grid/', ({ request }) => {
        seen.push(request.headers.get('X-Space'))
      }),
    )
    const { user } = await openTeacher()
    await keepGradeOnDevice()
    await user.click(tab(/Parent/))
    await screen.findByRole('navigation', PARENT_NAV)
    await syncPending(account().id, { force: true })
    expect(seen.length).toBeGreaterThan(0)
    expect(new Set(seen)).toEqual(new Set(['TEACHER']))
    expect(mockDb.grades.some((g) => g.school === SCHOOL_A_ID && g.value === 13)).toBe(true)
    await waitFor(() => expect(tab(/Travail/)).not.toHaveTextContent('à envoyer'))
  })

  it('accepte une école comme enseignant depuis la page de choix', async () => {
    const { user } = await signIn()
    const slip = await screen.findByRole('region', { name: `Demande de ${LAURIERS}` })
    await user.click(within(slip).getByRole('button', { name: 'Accepter' }))
    await screen.findByText(`${LAURIERS} est maintenant reliée à votre compte.`)
    expect(await screen.findByRole('button', LAURIERS_BOOK)).toBeInTheDocument()
  })
})

describe('Un second espace', () => {
  /** L'école Les Lauriers inscrit comme enseignant quelqu'un qui n'est que parent. */
  function askParentToTeach(email: string) {
    const parent = mockDb.users.find((u) => u.email === email)!
    const lauriers = mockDb.teachers.find((t) => t.school === SCHOOL_C_ID && t.user === null)!
    mockDb.teacherLinkRequests.length = 0
    mockDb.teacherLinkRequests.push({
      id: 'demande',
      teacher: lauriers.id,
      teacher_user: parent.id,
      created_at: '2026-06-12T08:00:00Z',
    })
  }

  it('ne s’ouvre à un parent qu’avec son accord', async () => {
    askParentToTeach('parent@ecole-demo-a.test')
    const { user } = await signIn('parent@ecole-demo-a.test')
    await screen.findByRole('button', PARENT_BOOK)
    expect(screen.queryByRole('button', TEACHER_BOOK)).not.toBeInTheDocument()

    const slips = await screen.findAllByRole('region', { name: `Demande de ${LAURIERS}` })
    const asTeacher = slips.find((slip) => slip.textContent?.includes('comme enseignant'))!
    await user.click(within(asTeacher).getByRole('button', { name: 'Accepter' }))
    await user.click(await screen.findByRole('button', LAURIERS_BOOK))
    await screen.findByRole('navigation', TEACHER_NAV)
  })

  it('n’apparaît jamais après un refus', async () => {
    askParentToTeach('parent@ecole-demo-a.test')
    const { user } = await signIn('parent@ecole-demo-a.test')
    await screen.findByRole('button', PARENT_BOOK)
    const denial = await screen.findByRole('button', { name: 'Je n’y travaille pas' })
    const slip = denial.closest('section')!
    await user.click(denial)
    await user.click(within(slip).getByRole('button', { name: 'Oui, refuser' }))
    await screen.findByRole('navigation', PARENT_NAV)
    expect(screen.queryByRole('group', { name: 'Vos espaces' })).not.toBeInTheDocument()
  })

  it.each([
    ['parent@ecole-demo-a.test', PARENT_NAV],
    ['enseignant.cp1.fr@ecole-demo-a.test', TEACHER_NAV],
  ])('ne change rien pour %s, qui n’en a qu’un', async (email, nav) => {
    await signIn(email)
    await screen.findByRole('navigation', nav)
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Vos espaces' })).not.toBeInTheDocument()
  })
})
