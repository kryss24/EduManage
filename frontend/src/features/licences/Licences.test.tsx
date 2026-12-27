import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { allModules, refusal } from './composition'

const named = (name: string) => mockDb.licences.find((licence) => licence.name === name)!
const column = (name: string) => screen.findByRole('region', { name })
const palette = (name: string | RegExp) => screen.getByRole('button', { name })

async function drag(source: Element, target: Element) {
  const dataTransfer = { setData: () => undefined, effectAllowed: '' }
  fireEvent.dragStart(source, { dataTransfer })
  // Le glissement est connu de la page juste après l'événement
  await new Promise((resolve) => setTimeout(resolve, 10))
  const over = createEvent.dragOver(target, { dataTransfer })
  fireEvent(target, over)
  if (over.defaultPrevented) fireEvent.drop(target, { dataTransfer })
  fireEvent.dragEnd(source, { dataTransfer })
  await new Promise((resolve) => setTimeout(resolve, 10))
  return over.defaultPrevented
}

describe('Composition d’une licence', () => {
  it('suit les licences reprises, même par une autre', () => {
    const premium = named('Premium')
    const before = allModules(premium, mockDb.licences).size
    named('Starter').modules.push('student_cards')
    expect(allModules(premium, mockDb.licences).size).toBe(before + 1)
  })

  it('refuse une boucle et ce qui est déjà repris', () => {
    const [starter, standard, premium] = [named('Starter'), named('Standard'), named('Premium')]
    const why = (target: typeof starter, item: Parameters<typeof refusal>[1]) =>
      refusal(target, item, mockDb.licences)
    expect(why(starter, { licence: premium.id })).toBe('Premium contient déjà Starter')
    expect(why(starter, { licence: starter.id })).toBe('C’est cette licence')
    expect(why(premium, { licence: starter.id })).toBe('Déjà reprise par une autre')
    expect(why(premium, { module: 'grades' })).toBe('Déjà repris de Starter')
    expect(why(standard, { module: 'honor_roll' })).toBeNull()
  })
})

describe('Page des licences', () => {
  beforeEach(() => seedMockSessionCookie('superadmin@edumanage.test'))

  it('se compose en glissant : ajouter, déplacer, retirer', async () => {
    const { container } = renderApp(['/settings'])
    const premium = await column('Premium')
    expect(await axe(container)).toHaveNoViolations()

    expect(await drag(palette(/Cartes d’élève/), premium)).toBe(true)
    expect(await screen.findByText('« Cartes d’élève » ajouté à Premium.')).toBeInTheDocument()
    expect(named('Premium').modules).toEqual(['student_cards'])

    // D'une colonne à l'autre : déplacé, pas copié
    const chip = within(premium).getByText('Cartes d’élève').closest('li')!
    expect(await drag(chip, await column('Starter'))).toBe(true)
    await waitFor(() => expect(named('Premium').modules).toEqual([]))
    expect(named('Starter').modules).toContain('student_cards')

    const moved = within(await column('Starter')).getByText('Cartes d’élève').closest('li')!
    expect(await drag(moved, screen.getByRole('region', { name: 'Mes licences' }).parentElement!)).toBe(true)
    await waitFor(() => expect(named('Starter').modules).not.toContain('student_cards'))
  })

  it('n’accepte pas un dépôt qui ferait une boucle', async () => {
    renderApp(['/settings'])
    const starter = await column('Starter')
    expect(await drag(palette('Contient tout de Premium'), starter)).toBe(false)
    expect(named('Starter').includes).toEqual([])
  })

  it('se compose aussi sans glisser, et se nomme', async () => {
    const user = userEvent.setup()
    renderApp(['/settings'])
    await column('Premium')
    await user.click(palette('Créer une licence'))
    await user.type(screen.getByLabelText('Nom de la licence'), 'premium')
    await user.selectOptions(screen.getByLabelText(/Contient déjà tout de/), 'Starter')
    await user.click(screen.getByRole('button', { name: 'Créer' }))
    expect(await screen.findByText('Une licence porte déjà ce nom.')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Nom de la licence'))
    await user.type(screen.getByLabelText('Nom de la licence'), 'Essai')
    await user.click(screen.getByRole('button', { name: 'Créer' }))
    expect(within(await column('Essai')).getByText('Contient tout de Starter')).toBeInTheDocument()

    palette(/Tableaux d’honneur/).focus()
    await user.keyboard('{Enter}')
    const dialog = within(screen.getByRole('dialog'))
    await user.click(dialog.getByRole('checkbox', { name: 'Essai' }))
    await waitFor(() => expect(named('Essai').modules).toEqual(['honor_roll']))
    await user.click(dialog.getByRole('button', { name: 'Terminé' }))

    // Une licence reprise par une autre ne se supprime pas
    await user.click(screen.getByRole('button', { name: 'Supprimer Starter' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByText(/Une autre licence contient tout/)).toBeInTheDocument()
  })

  it('reste réservée au super administrateur', async () => {
    seedMockSessionCookie('admin@ecole-demo-a.test')
    renderApp(['/settings?tab=licences'])
    await screen.findByRole('tab', { name: 'Établissement' })
    expect(screen.queryByRole('tab', { name: 'Licences' })).not.toBeInTheDocument()
    const admin = mockDb.users.find((u) => u.email === 'admin@ecole-demo-a.test')!
    const response = await fetch('/api/licences/', {
      headers: { Authorization: `Bearer mock-access-::${admin.id}::1` },
    })
    expect(response.status).toBe(403)
  })
})
