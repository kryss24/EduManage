import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb, setSimulationConfig } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { purgeOfflineData } from './db'

const EMAIL = 'enseignant.cp1.fr@ecole-demo-a.test'

function setNetwork(isOnline: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(isOnline)
  fireEvent(window, new Event(isOnline ? 'online' : 'offline'))
}

function entryPath() {
  const user = mockDb.users.find((u) => u.email === EMAIL)!
  const teacher = mockDb.teachers.find((t) => t.user === user.id)!
  const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1' && c.school === user.schoolId)!
  const subject = mockDb.subjects.find(
    (s) => s.classroom === cp1.id && s.teacher === teacher.id && s.name === 'Mathématiques',
  )!
  const sequence = mockDb.sequences.find(
    (s) => s.academic_year === cp1.academic_year && s.number === 6,
  )!
  return `/grades/entry?subject=${subject.id}&sequence=${sequence.id}`
}

async function prepare() {
  const user = userEvent.setup()
  seedMockSessionCookie(EMAIL)
  const view = renderApp([entryPath()])
  await user.click(await screen.findByRole('button', { name: 'Préparer hors connexion' }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText(/ne sont pas chiffrées/)).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Garder cette grille' }))
  await screen.findByText(/Grille prête hors connexion/)
  return { user, ...view }
}

async function typeFirstGrade(user: ReturnType<typeof userEvent.setup>, value: string) {
  const input = (await screen.findAllByLabelText(/^Note de /))[0]!
  await user.clear(input)
  await user.type(input, value)
  await user.click(screen.getAllByRole('button', { name: 'Enregistrer' })[0]!)
}

afterEach(async () => {
  vi.restoreAllMocks()
  setSimulationConfig({ gradeConflict: false })
  await purgeOfflineData(mockDb.users.find((u) => u.email === EMAIL)!.id)
})

describe('Parcours hors connexion', () => {
  it('saisit sans réseau, rouvre l’application, puis synchronise au retour', async () => {
    const { user, unmount } = await prepare()
    setNetwork(false)
    await typeFirstGrade(user, '16')
    await screen.findByText(/1 note gardée sur cet appareil/)
    unmount()

    // Application rouverte sans réseau : la grille et la note sont toujours là
    const { container } = renderApp([entryPath()])
    expect((await screen.findAllByLabelText(/^Note de /))[0]).toHaveValue('16')
    expect(screen.getByText('Hors connexion.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Voir mes grilles' }))
    await screen.findByText('1 note en attente')
    expect(await axe(container)).toHaveNoViolations()

    setNetwork(true)
    await screen.findByText(/Aucune grille sur cet appareil/)
    expect(mockDb.grades.some((g) => g.value === 16 && g.updated_at > '2026-06-02T10:00:00Z')).toBe(
      true,
    )
  })

  it('présente un conflit et respecte le choix, puis prévient avant de se déconnecter', async () => {
    const { user, container } = await prepare()
    setNetwork(false)
    await typeFirstGrade(user, '16')
    await screen.findByText(/1 note gardée/)

    await user.click(screen.getByRole('button', { name: 'Déconnexion' }))
    const dialog = await screen.findByRole('dialog', { name: 'Notes pas encore envoyées' })
    await user.click(within(dialog).getByRole('button', { name: 'Rester connecté' }))

    setSimulationConfig({ gradeConflict: true })
    setNetwork(true)
    await screen.findByText(/1 note à départager/)
    await user.click(screen.getAllByRole('link', { name: /Voir mes grilles/ })[0]!)
    await screen.findByRole('heading', { name: 'Notes à départager' })
    expect(await axe(container)).toHaveNoViolations()
    await user.click(screen.getByRole('button', { name: /^Garder ma note : 16/ }))
    await screen.findByText(/Aucune grille sur cet appareil/)
    await waitFor(() => expect(mockDb.grades.some((g) => g.value === 16)).toBe(true))
  })
})
