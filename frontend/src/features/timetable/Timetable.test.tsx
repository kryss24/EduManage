import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockDb } from '../../mocks/db'
import { entriesOf, periodsOf } from '../../mocks/timetable'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { DAY_NAMES, addDays, mondayOf, toIsoDate } from '../../utils/week'

const ADMIN = 'admin@ecole-demo-a.test'
const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const PARENT = 'parent@ecole-demo-a.test'
const school = () => mockDb.users.find((user) => user.email === ADMIN)!.schoolId!
const room = (name: string) =>
  mockDb.classrooms.find((c) => c.name === name && c.school === school())!.id
const rooms = () => mockDb.timetable.rooms.map((r) => r.name)
const monday = mondayOf(toIsoDate(new Date()))
const lessonsOf = (name: string) => entriesOf(school()).filter((e) => e.classroom_name === name)

/** Première case vide du CM2, avec une matière dont l'enseignant est pris, et une autre libre. */
function emptySlot() {
  const periods = periodsOf(school()).filter((p) => !p.is_break)
  const entries = entriesOf(school())
  const subjects = mockDb.subjects.filter((s) => s.classroom === room('CM2'))
  for (const day of [1, 2, 3, 4, 5]) {
    for (const period of periods) {
      const here = entries.filter((e) => e.day === day && e.period === period.id)
      if (here.some((e) => e.classroom === room('CM2'))) continue
      const isBusy = (s: { teacher: string }) => here.some((e) => e.teacher === s.teacher)
      const busy = subjects.find(isBusy)
      const free = subjects.find((s) => !isBusy(s))
      if (busy && free) {
        const name = `Ajouter un cours, ${DAY_NAMES[day - 1]} ${period.start_time}`
        return { name, day, period, busy, free }
      }
    }
  }
  throw new Error('Aucune case utilisable')
}

describe('Emploi du temps', () => {
  it('refuse un enseignant déjà pris, puis place le cours', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    // Comme les navigateurs récents
    Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as () => void
    renderApp([`/timetable?classroom=${room('CM2')}`])
    expect(await screen.findByText('24 cours placés sur 30 cases')).toBeInTheDocument()
    const slot = emptySlot()
    await user.click(screen.getByRole('button', { name: slot.name }))

    const panel = within(screen.getByRole('form', { name: 'Ajouter un cours' }))
    await panel.findByRole('option', { name: slot.busy.name })
    await user.selectOptions(panel.getByLabelText('Matière'), slot.busy.id)
    expect(await panel.findByRole('alert')).toHaveTextContent('a déjà cours avec la classe CM1')
    expect(panel.getByRole('button', { name: 'Ajouter' })).toBeDisabled()

    await user.selectOptions(panel.getByLabelText('Matière'), slot.free.id)
    await waitFor(() => expect(panel.getByRole('button', { name: 'Ajouter' })).toBeEnabled())
    await user.click(panel.getByRole('button', { name: 'Ajouter' }))
    expect(await screen.findByText('25 cours placés sur 30 cases')).toBeInTheDocument()
    expect(screen.queryByRole('form')).toBeNull()
  })

  it('annule un cours à une date, puis revient au cours prévu', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    mockDb.timetable.changes = []
    renderApp([`/timetable?classroom=${room('CP1')}&date=${monday}`])
    const first = lessonsOf('CP1')[0]!
    const cells = await screen.findAllByRole('button', { name: new RegExp(first.subject_name) })
    await user.click(cells[0]!)
    await user.type(screen.getByLabelText('Motif (facultatif)'), 'Grippe')
    await user.click(screen.getByRole('button', { name: 'Enregistrer le changement' }))

    const table = within(await screen.findByRole('region', { name: 'Changements de la semaine' }))
    expect(await table.findByText('Annulé')).toBeInTheDocument()
    expect(table.getByText('Grippe')).toBeInTheDocument()
    await user.click(table.getByRole('button', { name: /^Revenir au cours prévu/ }))
    expect(await table.findByText(/^Aucun changement/)).toBeInTheDocument()
    expect(mockDb.timetable.changes).toHaveLength(0)
  })

  it('n’enregistre les horaires et les salles qu’au bouton du bas', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/settings?tab=schedule'])
    await user.click(await screen.findByRole('button', { name: 'Ajouter une salle' }))
    const save = screen.getByRole('button', { name: 'Enregistrer' })
    await user.type(screen.getByLabelText('Nom de la salle'), 'salle 1')
    expect(screen.getByRole('alert')).toHaveTextContent('Une salle porte déjà ce nom.')
    await user.clear(screen.getByLabelText('Nom de la salle'))
    await user.type(screen.getByLabelText('Nom de la salle'), 'Atelier')
    expect(save).toBeDisabled() // la ligne ouverte n'est pas encore ajoutée
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    await user.click(screen.getByRole('checkbox', { name: 'Samedi' }))
    expect(rooms()).not.toContain('Atelier')

    // Changer d'onglet ne perd rien, « Annuler » remet tout
    await user.click(screen.getByRole('tab', { name: 'Notes' }))
    await user.click(screen.getByRole('tab', { name: 'Horaires et salles' }))
    expect(await screen.findByRole('cell', { name: 'Atelier' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('cell', { name: 'Atelier' })).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Samedi' })).not.toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'Samedi' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Horaires et salles enregistrés.')).toBeInTheDocument()
    expect(mockDb.timetable.schoolDays.get(school())).toContain(6)
  })

  it('refuse tout l’enregistrement si une plage sert encore', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/settings?tab=schedule'])
    await user.click(await screen.findByRole('button', { name: 'Désactiver Bibliothèque' }))
    await user.click(screen.getByRole('button', { name: 'Supprimer 1re heure' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/Des cours sont placés sur « 1re heure »/)).toBeInTheDocument()
    const library = mockDb.timetable.rooms.find((r) => r.name === 'Bibliothèque')!
    expect(library.is_active).toBe(true)
    expect(screen.getByRole('button', { name: 'Réactiver Bibliothèque' })).toBeInTheDocument()
  })

  it('montre au parent le cours annulé, sans le motif', async () => {
    seedMockSessionCookie(PARENT)
    const user = userEvent.setup()
    renderApp(['/parent/timetable'])
    await user.click(await screen.findByRole('button', { name: 'Mardi' }))
    // Le week-end, la page s'ouvre sur la semaine suivante
    const today = toIsoDate(new Date())
    if (today >= addDays(monday, 5)) {
      await user.click(screen.getByRole('button', { name: 'Semaine précédente' }))
    }
    expect(await screen.findByText('Annulé')).toBeInTheDocument()
    expect(screen.getByText(/^Fin des cours à/)).toBeInTheDocument()
    expect(screen.queryByText(/Réunion pédagogique/)).toBeNull()
    expect(screen.queryByRole('button', { name: /imprimer|télécharger/i })).toBeNull()
  })

  it('compte les heures de l’enseignant, sans la vue de la direction', async () => {
    seedMockSessionCookie(TEACHER)
    renderApp(['/my-lessons'])
    expect(await screen.findByText(/^\d+ heures de cours cette semaine$/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mes cours' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Emploi du temps' })).toBeNull()
  })
})
