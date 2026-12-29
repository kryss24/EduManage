import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const template = (name: string) => mockDb.documentTemplates.find((item) => item.name === name)!
const editor = (name: string) => `/settings/templates/${template(name).id}`
const card = async (name: string) =>
  (await screen.findByRole('heading', { name, level: 4 })).closest('article')!
const saved = () => screen.findByText('Brouillon enregistré', undefined, { timeout: 3000 })
const onSheet = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Document' })).getAllByRole('button', { name })

describe('Modèles de l’école', () => {
  beforeEach(() => {
    seedMockSessionCookie('admin@ecole-demo-a.test')
    // Absent de jsdom
    HTMLElement.prototype.setPointerCapture = vi.fn()
  })

  it('montre les modèles, en change, et en supprime un après confirmation', async () => {
    const user = userEvent.setup()
    renderApp(['/settings?tab=templates'])
    const own = await card('Bulletin 2026')
    expect(within(own).getByText('Utilisé')).toBeInTheDocument()
    expect(within(await card('Carte 2026')).getByText('2 zones à placer')).toBeInTheDocument()

    const report = screen.getByRole('region', { name: 'Bulletin' })
    await user.click(within(report).getByRole('button', { name: 'Utiliser' }))
    await waitFor(() => expect(template('Bulletin 2026').is_used).toBe(false))
    await user.click(await within(own).findByRole('button', { name: 'Utiliser' }))
    await waitFor(() => expect(template('Bulletin 2026').is_used).toBe(true))

    await user.click(screen.getByRole('button', { name: 'Supprimer Bulletin 2026' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Les bulletins déjà publiés ne changent pas')
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer le modèle' }))
    await waitFor(() => expect(screen.queryByText('Bulletin 2026')).not.toBeInTheDocument())
  })

  it('importe un document, puis ouvre l’éditeur', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderApp(['/settings?tab=templates'])
    const input = await screen.findByLabelText('Importer : Bulletin')
    await user.upload(input, new File(['x'], 'bulletin.docx'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choisissez un PDF')
    await user.upload(input, new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'gros.png'))
    expect(await screen.findByRole('alert')).toHaveTextContent('dépasse 4 Mo')

    await user.upload(input, new File(['%PDF-'], 'Bulletin T1.pdf', { type: 'application/pdf' }))
    expect(await screen.findByRole('heading', { name: 'Bulletin T1', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Utiliser ce modèle' })).toBeDisabled()
  })

  it('place, règle et retire une information', async () => {
    const user = userEvent.setup()
    renderApp([editor('Carte 2026')])
    const use = await screen.findByRole('button', { name: 'Utiliser ce modèle' })
    expect(use).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Matricule' }))
    await user.click(screen.getByRole('button', { name: 'Photo' }))
    await saved()
    const zones = () => template('Carte 2026').zones
    expect(zones().map((zone) => zone.key)).toEqual(['student_name', 'matricule', 'photo'])
    expect(use).toBeEnabled()

    // Au clavier : déplacer, puis agrandir
    const photo = onSheet(/^Photo, à 4 mm/)[0]!
    photo.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}{Shift>}{ArrowRight}{/Shift}')
    const left = screen.getByLabelText('Depuis la gauche')
    expect(left).toHaveValue('6')
    await user.clear(left)
    await user.type(left, '7,5{Enter}')
    await user.click(screen.getByLabelText('Effacer ce qui est écrit dessous'))
    await waitFor(() =>
      expect(zones()[2]).toMatchObject({ x: 7.5, y: 18, width: 25, cover: null }),
    )

    await user.click(use)
    expect(await screen.findByText(/prochaines cartes imprimées/)).toBeInTheDocument()
    expect(template('Carte 2026').is_used).toBe(true)

    await user.click(onSheet(/^Matricule/)[0]!)
    await user.click(screen.getByRole('button', { name: 'Retirer cette zone' }))
    expect(await screen.findByText('Matricule', { selector: 'strong' })).toBeInTheDocument()
    await waitFor(() => expect(zones()).toHaveLength(2))
  })

  it('efface plusieurs endroits d’un document déjà rempli', async () => {
    const user = userEvent.setup()
    renderApp([editor('Bulletin 2026')])
    const add = await screen.findByRole('button', { name: 'Cache' })
    await user.click(add)
    await user.click(add)
    expect(onSheet(/^Cache/)).toHaveLength(2)
    await waitFor(() => {
      const masks = template('Bulletin 2026').zones.filter((zone) => zone.key === 'mask')
      expect(masks.map((zone) => zone.cover)).toEqual(['#ffffff', '#ffffff'])
    })
    expect(await screen.findByRole('button', { name: 'Appliquer les changements' })).toBeEnabled()
  })

  it('se glisse à la souris, depuis la liste puis sur le document', async () => {
    renderApp([editor('Bulletin 2026')])
    const source = await screen.findByRole('button', { name: 'Matricule' })
    const target = screen.getByRole('group', { name: 'Document' })
    const sheet = target.querySelector('[data-sheet]')!
    sheet.getBoundingClientRect = () => new DOMRect(0, 0, 420, 594)
    const dataTransfer = { setData: () => undefined, effectAllowed: '' }
    fireEvent.dragStart(source, { dataTransfer })
    const drop = createEvent.drop(target, { dataTransfer })
    Object.defineProperties(drop, { clientX: { value: 200 }, clientY: { value: 100 } })
    fireEvent(target, drop)
    // Centrée sur le point : 100 mm et 50 mm, moins la moitié de sa taille
    const zone = await screen.findByRole('button', { name: /^Matricule, à 77.5 mm.* 46.5 mm/ })

    const pointer = (type: string, clientX: number, clientY: number) =>
      fireEvent(zone, new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY }))
    pointer('pointerdown', 200, 100)
    pointer('pointermove', 220, 100)
    pointer('pointerup', 220, 100)
    pointer('pointermove', 400, 400)
    expect(onSheet(/^Matricule, à 87.5 mm/)).toHaveLength(1)
    await saved()
  })

  it('dit quand le brouillon n’est pas enregistré, et montre un exemple', async () => {
    const user = userEvent.setup()
    renderApp([editor('Bulletin 2026')])
    await user.click(await screen.findByRole('button', { name: 'Voir un exemple' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Awa EXEMPLE')).toBeInTheDocument()
    expect(within(dialog).getByText('Mathématiques')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Fermer' }))

    server.use(
      http.patch('/api/document-templates/:id/', () => new HttpResponse(null, { status: 500 }), {
        once: true,
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Matricule' }))
    await user.click(await screen.findByRole('button', { name: 'Réessayer' }, { timeout: 3000 }))
    await saved()
    expect(template('Bulletin 2026').zones.at(-1)!.key).toBe('matricule')
  })
})
