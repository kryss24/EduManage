import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { resetMockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { allGuides, GUIDES_BY_ROLE, searchGuides } from './guides'

const open = (email: string, path: string) => {
  seedMockSessionCookie(`${email}@ecole-demo-a.test`)
  renderApp([path])
  return userEvent.setup()
}

beforeEach(() => resetMockDb({ latencyMs: 0 }))
afterEach(() => vi.restoreAllMocks())

describe('Aide', () => {
  it('donne une seule adresse à chaque guide d’un rôle', () => {
    for (const chapters of Object.values(GUIDES_BY_ROLE)) {
      const slugs = allGuides(chapters).map(({ slug }) => slug)
      expect(new Set(slugs).size).toBe(slugs.length)
    }
  })

  it('cherche sans tenir compte des accents ni de l’apostrophe', () => {
    const found = allGuides(searchGuides(GUIDES_BY_ROLE.SCHOOL_ADMIN, "eleve tableaux d'honneur"))
    expect(found.map(({ slug }) => slug)).toContain('remettre-les-tableaux-d-honneur')
    expect(searchGuides(GUIDES_BY_ROLE.SCHOOL_ADMIN, 'girafe')).toEqual([])
  })

  it('la direction trouve une tâche, lit ses étapes et passe au guide suivant', async () => {
    const user = open('admin', '/help')
    await screen.findByRole('heading', { name: 'Aide' })
    expect(await axe(document.body)).toHaveNoViolations()
    await user.type(screen.getByLabelText('Chercher une tâche'), 'publier notes')
    expect(screen.queryByRole('link', { name: /Créer les classes/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /^Valider et publier les notes/ }))

    const main = within(await screen.findByRole('main'))
    await main.findByRole('heading', { level: 1, name: 'Valider et publier les notes' })
    expect(main.getAllByRole('img', { name: /^Écran de l’étape/ })).toHaveLength(3)
    expect(await axe(document.body)).toHaveNoViolations()
    await user.click(main.getByRole('link', { name: 'Guide suivant : Imprimer les bulletins' }))
    await main.findByRole('heading', { level: 1, name: 'Imprimer les bulletins' })
  })

  it.each([
    ['enseignant.cp1.fr', 'Faire l’appel', 'Fixer la pension'],
    ['caisse', 'Encaisser une tranche', 'Annuler un paiement'],
  ])('%s ne voit que les guides de son rôle', async (email, mine, other) => {
    open(email, '/help')
    expect(await screen.findByRole('link', { name: new RegExp(`^${mine}`) })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: new RegExp(`^${other}`) })).not.toBeInTheDocument()
  })

  it('le guide d’un autre rôle n’existe pas dans cet espace', async () => {
    open('caisse', '/help/annuler-un-paiement')
    expect(await screen.findByText('Ce guide n’existe pas dans votre espace.')).toBeInTheDocument()
  })

  it('le parent passe de son profil à un guide, puis à l’écran concerné', async () => {
    const user = open('parent', '/parent/profile')
    await user.click(await screen.findByRole('link', { name: 'Aide' }))
    expect(await axe(document.body)).toHaveNoViolations()
    await user.click(await screen.findByRole('link', { name: 'Justifier une absence' }))
    expect(await screen.findByRole('link', { name: 'Ouvrir les absences' })).toHaveAttribute(
      'href',
      '/parent/attendance',
    )
    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('imprime tous les guides une fois leurs images prêtes', async () => {
    HTMLImageElement.prototype.decode = () => Promise.resolve()
    let printed = 0
    vi.spyOn(window, 'print').mockImplementation(() => {
      printed = document.querySelectorAll('.receipt-print .guide-print').length
    })
    const user = open('admin', '/help')
    await user.click(await screen.findByRole('button', { name: 'Imprimer tout le guide' }))
    await waitFor(() => expect(printed).toBe(allGuides(GUIDES_BY_ROLE.SCHOOL_ADMIN).length))
    await waitFor(() => expect(document.querySelector('.receipt-print')).toBeNull())
  })
})
