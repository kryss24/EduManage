import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { mockDb } from '../../mocks/db'
import { classStandings, findRoll } from '../../mocks/honorRolls'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { formatAverage, pupilName } from './design'

const ADMIN = 'admin@ecole-demo-a.test'
const school = () => mockDb.users.find((user) => user.email === ADMIN)!.schoolId!
const room = (name: string) =>
  mockDb.classrooms.find((c) => c.name === name && c.school === school())!.id
const page = (name: string, period = 'T1') =>
  `/grades/honor-rolls?classroom=${room(name)}&period=${period}`

describe('Tableaux d’honneur', () => {
  let sent: { students?: string[] }[]

  /** Trois élèves au tableau, personne de retiré. */
  const threePupils = () => {
    const standings = classStandings(mockDb, room('CP1'), 'T1')
    const roll = findRoll(mockDb, room('CP1'), 'T1')!
    Object.assign(roll, { min_average: standings[2]!.average, removals: [] })
    mockDb.classHonorMinimums.set(room('CP1'), roll.min_average)
    return standings.slice(0, 3).map((standing) => {
      const student = mockDb.students.find((s) => s.id === standing.student)!
      return { ...standing, name: pupilName(student), first: student.first_name }
    })
  }

  beforeEach(() => {
    seedMockSessionCookie(ADMIN)
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    sent = []
    server.use(
      http.post('/api/honor-rolls/print/', async ({ request }) => {
        sent.push((await request.clone().json()) as { students?: string[] })
      }),
    )
  })

  it('imprime toute la liste, une partie, ou un seul élève', async () => {
    const user = userEvent.setup()
    const [first, second] = threePupils()
    renderApp([page('CP1')])
    await user.click(await screen.findByRole('button', { name: 'Imprimer les 3 tableaux' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.students).toBeUndefined()

    await user.click(screen.getByRole('checkbox', { name: `Sélectionner ${first!.name}` }))
    const two = await screen.findByRole('button', { name: 'Imprimer les 2 tableaux' })
    await waitFor(() => expect(two).toBeEnabled())
    await user.click(two)
    await waitFor(() => expect(sent[1]?.students).toHaveLength(2))
    expect(sent[1]!.students).not.toContain(first!.student)

    const one = screen.getByRole('button', { name: `Imprimer le tableau de ${second!.name}` })
    await waitFor(() => expect(one).toBeEnabled())
    await user.click(one)
    await waitFor(() => expect(sent[2]?.students).toEqual([second!.student]))
  })

  it('montre dans l’aperçu l’élève choisi', async () => {
    const user = userEvent.setup()
    const [first, second] = threePupils()
    renderApp([page('CP1')])
    const preview = within(await screen.findByRole('region', { name: 'Aperçu' }))
    expect(preview.getByText(new RegExp(formatAverage(first!.average)))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: second!.name }))
    expect(
      preview.getByText(`pour sa moyenne de ${formatAverage(second!.average)} au trimestre 1`),
    ).toBeInTheDocument()
  })

  it('retire un élève avec un motif, puis le remet', async () => {
    const user = userEvent.setup()
    const [, second] = threePupils()
    renderApp([page('CP1')])
    await user.click(await screen.findByRole('button', { name: `Retirer ${second!.name}` }))
    const confirm = screen.getByRole('button', { name: 'Retirer du tableau' })
    expect(confirm).toBeDisabled()
    await user.type(screen.getByLabelText(/Motif du retrait/), 'Absences répétées')
    await user.click(confirm)
    const removed = within(await screen.findByRole('region', { name: 'Retirés' }))
    expect(removed.getByText('Absences répétées')).toBeInTheDocument()
    expect(screen.getByText(/^2 élèves inscrits sur \d+, 1 retiré$/)).toBeInTheDocument()
    await user.click(removed.getByRole('button', { name: `Remettre ${second!.name} au tableau` }))
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Retirés' })).not.toBeInTheDocument(),
    )
    expect(screen.getByText(/^3 élèves inscrits sur \d+$/)).toBeInTheDocument()
  })

  it('garde l’ancienne moyenne minimale tant que la direction ne l’applique pas', async () => {
    const user = userEvent.setup()
    threePupils()
    mockDb.classHonorMinimums.set(room('CP1'), 0)
    renderApp([page('CP1')])
    await user.click(await screen.findByRole('button', { name: 'Appliquer 0 / 20 à cette liste' }))
    const size = classStandings(mockDb, room('CP1'), 'T1').length
    expect(
      await screen.findByText(`${size} élèves inscrits sur ${size}`),
    ).toBeInTheDocument()
  })

  it('attend les notes à publier, et crée une liste qui manque', async () => {
    const user = userEvent.setup()
    mockDb.honorRolls = mockDb.honorRolls.filter((roll) => roll.classroom !== room('CP1'))
    renderApp([page('CP1', 'T3')])
    expect(await screen.findByText('Liste pas encore prête')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Période'), 'T1')
    await user.click(await screen.findByRole('button', { name: 'Créer la liste' }))
    expect(await screen.findByText(/inscrits? sur/)).toBeInTheDocument()
    expect(findRoll(mockDb, room('CP1'), 'T1')?.min_average).toBe(13)
  })
})

describe('Réglages des tableaux d’honneur', () => {
  beforeEach(() => seedMockSessionCookie(ADMIN))

  it('règle la période, l’école et une classe', async () => {
    const user = userEvent.setup()
    renderApp(['/settings?tab=honor-rolls'])
    await user.click(await screen.findByLabelText('Chaque séquence'))
    const minimum = screen.getByLabelText('Pour toute l’école')
    await user.clear(minimum)
    await user.type(minimum, '15,5')
    expect(screen.getAllByText('Comme l’école : 15,5').length).toBeGreaterThan(1)
    await user.click(screen.getByRole('button', { name: 'Changer pour CP2' }))
    const own = screen.getByLabelText('Moyenne minimale pour CP2')
    await user.clear(own)
    await user.type(own, '21')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/entre 0 et 20/)).toBeInTheDocument()
    await user.clear(own)
    await user.type(own, '13')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Réglages enregistrés.')).toBeInTheDocument()
    expect(mockDb.honorRollSettings.get(school())).toEqual({
      frequency: 'SEQUENCE',
      min_average: 15.5,
    })
    expect(mockDb.classHonorMinimums.get(room('CP2'))).toBe(13)

    await user.click(
      screen.getByRole('button', { name: 'Reprendre celle de l’école pour CP2' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(mockDb.classHonorMinimums.has(room('CP2'))).toBe(false))
  })
})

describe('Tableau d’honneur vu par un parent', () => {
  it('l’annonce sans document à télécharger, et se tait après un retrait', async () => {
    seedMockSessionCookie('parent@ecole-demo-a.test')
    const user = userEvent.setup()
    // Tous les élèves sont au tableau, dans toutes les classes
    for (const roll of mockDb.honorRolls) Object.assign(roll, { min_average: 0, removals: [] })
    const { unmount } = renderApp(['/parent/results'])
    const select = await screen.findByLabelText('Séquence des résultats')
    const second = within(select).getByRole('option', { name: /Séquence 2, trimestre 1/ })
    await user.selectOptions(select, second)
    const box = within(await screen.findByRole('region', { name: 'Tableau d’honneur' }))
    expect(
      box.getByText(/est au tableau d’honneur du trimestre 1 avec \d+,\d\d \/ 20\./),
    ).toBeInTheDocument()
    expect(box.queryByRole('button')).not.toBeInTheDocument()
    expect(box.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Autres tableaux d’honneur' })).toHaveTextContent(
      'trimestre 2',
    )
    unmount()

    const removal = { reason: 'Secret', removed_at: '', removed_by_name: '' }
    for (const roll of mockDb.honorRolls) {
      roll.removals = mockDb.students.map((s) => ({ ...removal, student: s.id }))
    }
    renderApp(['/parent/results'])
    await screen.findByText('Notes par matière')
    expect(screen.queryByText(/tableaux? d’honneur/i)).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('Secret')
  })
})
