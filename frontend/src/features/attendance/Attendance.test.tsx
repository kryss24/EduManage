import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { attendance, pupilsOf, slotsOfDay } from '../../mocks/attendance'
import { mockDb, resetMockDb } from '../../mocks/db'
import { getMockSchoolSettings } from '../../mocks/schoolSettings'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { purgeOfflineData } from '../offline/db'

const ADMIN = 'admin@ecole-demo-a.test'
const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const PARENT = 'parent@ecole-demo-a.test'
const TODAY = '2027-01-13'

const classId = (name: string) =>
  mockDb.classrooms.find((c) => c.name === name && c.school === SCHOOL_A_ID)!.id
const fullName = (p: { last_name: string; first_name: string }) => `${p.last_name} ${p.first_name}`
const callOf = (name: string) =>
  attendance().rollCalls.find((r) => r.classroom === classId(name) && r.date === TODAY)

/** Un mercredi à 10 h : le matin a commencé, pas l'après-midi. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00`) })
  resetMockDb({ latencyMs: 0 })
})
afterEach(async () => {
  vi.useRealTimers()
  // Chaque test part d'un téléphone vide
  for (const { id } of mockDb.users) await purgeOfflineData(id)
})

describe('Faire l’appel', () => {
  it('n’envoie que les absents et les retardataires, puis revient à « Mes cours »', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    renderApp(['/my-lessons'])
    await user.click(await screen.findByRole('link', { name: 'Faire l’appel, Matin, CP1' }))
    const pupils = pupilsOf(classId('CP1'))
    const [first, second, third] = pupils
    const line = (pupil = first!) => within(screen.getByRole('group', { name: fullName(pupil) }))
    const finish = await screen.findByRole('button', { name: 'Terminer l’appel' })

    await user.click(line(first).getByRole('button', { name: 'Absent' }))
    await user.click(line(second).getByRole('button', { name: 'Retard' }))
    await user.click(line(third).getByRole('button', { name: 'Absent' }))
    await user.click(line(third).getByRole('button', { name: 'Absent' }))
    const count = pupils.length - 2
    expect(screen.getByText(`${count} présents, 1 absent, 1 retard`)).toBeInTheDocument()

    const minutes = screen.getByLabelText(`Minutes de retard, ${fullName(second!)}`)
    expect(minutes).toHaveValue('10')
    await user.clear(minutes)
    expect(finish).toBeDisabled()
    await user.type(minutes, '5')
    expect(screen.getByText('Moins de 10 min : compté présent.')).toBeInTheDocument()
    await user.type(minutes, '0')
    await user.click(finish)

    expect(await screen.findByText('Terminé à 10:00')).toBeInTheDocument()
    const marks = attendance().absences.filter((a) => a.roll_call === callOf('CP1')!.id)
    expect(marks.map((m) => [m.student, m.status, m.late_minutes])).toEqual([
      [first!.id, 'ABSENT', 0],
      [second!.id, 'LATE', 50],
    ])
  })

  it('cherche un élève sans perdre les choix déjà faits', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    renderApp([`/roll-call?classroom=${classId('CP1')}&date=${TODAY}&start=07:30`])
    const [first, ...others] = pupilsOf(classId('CP1'))
    const group = await screen.findByRole('group', { name: fullName(first!) })
    await user.click(within(group).getByRole('button', { name: 'Absent' }))
    await user.type(screen.getByLabelText('Chercher un élève'), fullName(others.at(-1)!))
    expect(screen.queryByRole('group', { name: fullName(first!) })).toBeNull()
    expect(screen.getByText(/, 1 absent, 0 retard$/)).toBeInTheDocument()
  })
})

describe('Absences vues par la direction', () => {
  it('justifie une absence, avec le nombre de lignes concernées', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/attendance'])
    const table = within(await screen.findByRole('table', { name: 'Absences et retards du jour' }))
    const row = table
      .getAllByRole('row')
      .find((r) => within(r).queryByText('Absent') && within(r).queryByText('À justifier'))!
    const name = within(row).getByRole('button').textContent!
    await user.click(within(row).getByRole('button'))

    const panel = within(screen.getByRole('form', { name: 'Justifier l’absence' }))
    expect(await panel.findByText(/à ces dates\.$/)).toBeInTheDocument()
    expect(panel.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.type(panel.getByLabelText('Motif'), 'maladie')
    await user.click(panel.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Motif enregistré.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Justifiées' }))
    expect((await screen.findAllByText('Justifiée : maladie')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(name).length).toBeGreaterThan(0)
    expect(screen.queryByRole('form')).toBeNull()
  })

  it('répond aux motifs des parents', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/attendance'])
    await user.click(await screen.findByRole('tab', { name: 'Motifs des parents (2)' }))
    const [answer] = await screen.findAllByLabelText('Réponse au parent (facultatif)')
    await user.type(answer!, 'certificat demandé')
    await user.click(screen.getAllByRole('button', { name: /^Refuser le motif/ })[0]!)
    expect(await screen.findByRole('tab', { name: 'Motifs des parents (1)' })).toBeInTheDocument()
    expect(attendance().justifications).toContainEqual(
      expect.objectContaining({
        status: 'REFUSED',
        answer: 'certificat demandé',
        reason: 'Deuil dans la famille',
      }),
    )
  })

  it('corrige un appel terminé, avec un motif obligatoire gardé dans l’historique', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/attendance?tab=roll-calls'])
    await user.click(await screen.findByRole('button', { name: 'Corriger l’appel, CM1, Matin' }))
    const panel = within(await screen.findByRole('form', { name: 'Appel de CM1, Matin' }))
    await user.click(panel.getByRole('button', { name: /^Voir / }))
    const call = callOf('CM1')!
    const isNoted = (id: string) =>
      attendance().absences.some((a) => a.roll_call === call.id && a.student === id)
    const pupil = pupilsOf(call.classroom).find((p) => !isNoted(p.id))!
    const line = within(panel.getByRole('group', { name: fullName(pupil) }))
    await user.click(line.getByRole('button', { name: 'Absent' }))
    expect(panel.getByText('Avant : présent')).toBeInTheDocument()
    const save = panel.getByRole('button', { name: 'Enregistrer la correction' })
    expect(save).toBeDisabled()
    await user.type(panel.getByLabelText('Motif de la correction *'), 'erreur de ligne')
    await user.click(save)

    expect(await screen.findByText('Correction enregistrée.')).toBeInTheDocument()
    const history = await screen.findByRole('region', { name: 'Corrections déjà faites' })
    expect(history).toHaveTextContent(
      `${fullName(pupil)}, présent devient absent. Motif : erreur de ligne`,
    )
    expect(isNoted(pupil.id)).toBe(true)
  })

  it('fait à la place de l’enseignant un appel oublié', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/attendance?tab=roll-calls'])
    await user.click(await screen.findByRole('link', { name: 'Faire l’appel, CP1, Matin' }))
    await user.click(await screen.findByRole('button', { name: 'Terminer l’appel' }))
    expect(
      await screen.findByRole('button', { name: 'Corriger l’appel, CP1, Matin' }),
    ).toBeInTheDocument()
    expect(callOf('CP1')!.done_by_name).toBe('Paul Mbarga')
  })
})

describe('Absences vues par le parent', () => {
  it('envoie un motif, qui attend la réponse de l’école', async () => {
    seedMockSessionCookie(PARENT)
    const user = userEvent.setup()
    renderApp(['/parent'])
    await user.click(await screen.findByRole('link', { name: 'Voir les absences' }))
    expect(await screen.findByText(/d’absence, dont .* non justifiée/)).toBeInTheDocument()
    expect(screen.getByText('Motif refusé par l’école : certificat demandé')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Donner un motif' }))
    const form = within(screen.getByRole('form'))
    const photo = new File(['texte'], 'certificat.pdf', { type: 'application/pdf' })
    await userEvent
      .setup({ applyAccept: false })
      .upload(form.getByLabelText('Pièce jointe, photo PNG ou JPG'), photo)
    expect(form.getByRole('alert')).toHaveTextContent('Choisissez une photo PNG ou JPG.')
    await user.type(form.getByLabelText('Motif'), 'Fièvre')
    await user.click(form.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByText('Motif envoyé, en attente de l’école')).toBeInTheDocument()
    expect(attendance().justifications.at(-1)).toMatchObject({
      reason: 'Fièvre',
      status: 'PENDING',
      from_parent: true,
    })
  })

  it('en offre Starter, montre les absences sans proposer de motif', async () => {
    mockDb.schools.find((s) => s.id === SCHOOL_A_ID)!.plan = 'STARTER'
    seedMockSessionCookie(PARENT)
    renderApp(['/parent/attendance'])
    expect((await screen.findAllByText('À justifier')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /^Donner un/ })).toBeNull()
  })
})

describe('Réglages des présences', () => {
  it('passe à un appel par cours, et cache alors l’heure de l’après-midi', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    const before = slotsOfDay(SCHOOL_A_ID, '2027-01-14').length
    renderApp(['/settings?tab=attendance'])
    expect(await screen.findByLabelText('L’après-midi commence à')).toHaveValue('12:00')
    await user.click(screen.getByRole('radio', { name: 'À chaque cours' }))
    expect(screen.queryByLabelText('L’après-midi commence à')).toBeNull()
    const minutes = screen.getByLabelText('Un élève est en retard à partir de')
    await user.clear(minutes)
    await user.type(minutes, '90')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Indiquez un nombre de minutes entre 1 et 60.')).toBeVisible()
    await user.clear(minutes)
    await user.type(minutes, '15')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(getMockSchoolSettings(SCHOOL_A_ID)).toMatchObject({
        roll_call_mode: 'LESSON',
        late_after_minutes: 15,
      }),
    )
    expect(slotsOfDay(SCHOOL_A_ID, '2027-01-14').length).toBeGreaterThan(before)
  })
})
