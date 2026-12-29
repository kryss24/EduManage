import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import type { CardsPrintInput } from '../../api/types/documentTemplates'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const school = () => mockDb.users.find((user) => user.email === 'admin@ecole-demo-a.test')!.schoolId
const cp1 = () => mockDb.classrooms.find((c) => c.name === 'CP1' && c.school === school())!
const pupils = () => mockDb.enrollments.filter((e) => e.classroom === cp1().id)

describe('Cartes d’élève', () => {
  let sent: CardsPrintInput[]

  beforeEach(() => {
    seedMockSessionCookie('admin@ecole-demo-a.test')
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    sent = []
    server.use(
      http.post('/api/student-cards/print/', async ({ request }) => {
        sent.push((await request.clone().json()) as CardsPrintInput)
      }),
    )
  })

  it('imprime la classe, une sélection ou une seule carte', async () => {
    const user = userEvent.setup()
    renderApp([`/students/cards?classroom=${cp1().id}`])
    const count = pupils().length
    const all = await screen.findByRole('button', { name: `Imprimer les ${count} cartes` })
    await user.click(screen.getByLabelText('Recto et verso'))
    await user.click(screen.getByLabelText('8 cartes (2 × 4)'))
    await user.click(screen.getByLabelText('Repères de coupe'))
    await user.click(all)
    const options = { classroom: cp1().id, both_sides: true, per_page: 8, crop_marks: false }
    await waitFor(() => expect(sent).toEqual([options]))

    const [first] = screen.getAllByRole('checkbox', { name: /^Sélectionner/ })
    await user.click(first!)
    // Le bouton reste bloqué tant que l'impression précédente n'est pas finie
    const one = await screen.findByRole('button', { name: 'Imprimer la carte' })
    await waitFor(() => expect(one).toBeEnabled())
    await user.click(one)
    await waitFor(() => expect(sent[1]?.students).toHaveLength(1))
    const single = screen.getAllByRole('button', { name: /^Imprimer la carte de/ })[1]!
    await waitFor(() => expect(single).toBeEnabled())
    await user.click(single)
    await waitFor(() => expect(sent[2]?.students).toHaveLength(1))
    expect(sent[2]!.students).not.toEqual(sent[1]!.students)
  })

  it('annonce les élèves sans photo, dont ceux d’un parent qui a refusé', async () => {
    const user = userEvent.setup()
    const [withPhoto] = pupils()
    mockDb.students.find((s) => s.id === withPhoto!.student)!.photo_url = 'data:image/png;base64,AA'
    renderApp([`/students/cards?classroom=${cp1().id}`])
    const missing = pupils().length - 1
    expect(await screen.findByText(new RegExp(`^${missing} élèves n’ont pas`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voir ces élèves' }))
    expect(screen.getAllByRole('checkbox', { name: /^Sélectionner/ })).toHaveLength(missing)
  })

  it('utilise la carte de l’école quand elle en a une', async () => {
    const template = mockDb.documentTemplates.find((item) => item.kind === 'student_card')!
    template.is_used = true
    renderApp([`/students/cards?classroom=${cp1().id}`])
    const link = await screen.findByRole('link', { name: 'Modifier le modèle' })
    await waitFor(() => expect(link).toHaveAttribute('href', `/settings/templates/${template.id}`))
    const card = (await screen.findAllByRole('listitem')).find((item) =>
      within(item).queryByRole('checkbox', { name: /^Sélectionner/ }),
    )!
    expect(within(card).queryByText('Né(e) le')).not.toBeInTheDocument()
  })

  it('est fermée aux enseignants', async () => {
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    renderApp(['/students/cards'])
    expect(await screen.findByText('Accès non autorisé')).toBeInTheDocument()
  })
})
