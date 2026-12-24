import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

describe('Contexte scolaire, Classes, Mes classes et Super Admin', () => {
  it('affiche le contexte scolaire en en-tête et un bandeau sans année active', async () => {
    seedMockSessionCookie('admin@ecole-demo-a.test')
    const firstRender = renderApp(['/classrooms'])

    await screen.findByText(/Année 2025-2026 · Séquence 6/, {}, { timeout: 4000 })
    expect(await screen.findByText('CM2 B')).toBeInTheDocument()
    firstRender.unmount()

    // Simule l'absence d'année active dans l'école A
    for (const year of mockDb.years) {
      if (year.school === '11111111-1111-4111-8111-111111111101') {
        year.is_active = false
      }
    }

    renderApp(['/classrooms'])
    await screen.findByText('Aucune année scolaire active')
    expect(screen.getByRole('link', { name: /Configurer le calendrier scolaire/i })).toHaveAttribute(
      'href',
      '/settings?tab=general',
    )
  })

  it('gère le CRUD complet des classes (400 doublon, 409 dépendances, détail) et respecte axe', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const { container } = renderApp(['/classrooms'])
    await screen.findByText('CM2 B')

    expect(await axe(container)).toHaveNoViolations()

    // 1b. Filtre recherche & niveau
    await user.type(screen.getByLabelText('Rechercher une classe'), 'CM2')
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'CP1' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: 'CM2 B' })).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Rechercher une classe'))
    await screen.findByRole('heading', { name: 'CP1' })

    // 1. Création d'une classe avec doublon (400) puis nom valide
    await user.click(screen.getByRole('button', { name: 'Ajouter une classe' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajouter une classe' })
    await user.type(within(dialog).getByLabelText('Nom de la classe'), 'CP1')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => {
      expect(within(dialog).getAllByText(/existe déjà/i).length).toBeGreaterThan(0)
    })

    await user.clear(within(dialog).getByLabelText('Nom de la classe'))
    await user.type(within(dialog).getByLabelText('Nom de la classe'), 'CP1 B')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await screen.findByText('CP1 B')

    // 2. Modification (l'année scolaire reste non modifiable)
    await user.click(screen.getByRole('button', { name: 'Modifier CP1 B' }))
    const editDialog = screen.getByRole('dialog', { name: /Modifier la classe CP1 B/i })
    expect(within(editDialog).getByLabelText('Année scolaire')).toBeDisabled()
    await user.clear(within(editDialog).getByLabelText('Nom de la classe'))
    await user.type(within(editDialog).getByLabelText('Nom de la classe'), 'CP1 C')
    await user.type(within(editDialog).getByLabelText('Capacité (facultatif)'), '37')
    await user.click(within(editDialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('CP1 C')
    expect(await screen.findByText('37')).toBeInTheDocument()

    // 3. Suppression refusée 409 sur classe avec dépendances (CP1)
    await user.click(screen.getByRole('button', { name: 'Supprimer CP1' }))
    const delDialog = screen.getByRole('dialog', { name: 'Supprimer la classe' })
    await user.click(within(delDialog).getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => {
      expect(within(delDialog).getByRole('alert')).toHaveTextContent(
        /inscriptions, matières, affectations ou notes/i,
      )
    })
    await user.click(within(delDialog).getByRole('button', { name: 'Annuler' }))

    // 4. Suppression réussie sur classe sans dépendances (CP1 C)
    await user.click(screen.getByRole('button', { name: 'Supprimer CP1 C' }))
    const delDialog2 = screen.getByRole('dialog', { name: 'Supprimer la classe' })
    await user.click(within(delDialog2).getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => {
      expect(screen.queryByText('CP1 C')).not.toBeInTheDocument()
    })

    // 5. Navigation vers le détail de la classe (sections réservées)
    await user.click(screen.getAllByRole('link', { name: 'Voir le détail' })[0]!)
    await screen.findByRole('heading', { name: 'Élèves' })
    expect(screen.getByRole('heading', { name: 'Enseignants' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Matières' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Classement' })).toBeInTheDocument()
  })

  it('limite l’enseignant à ses propres classes en lecture seule sur /my-classes', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    renderApp(['/my-classes'])

    await screen.findByRole('heading', { name: 'Mes classes' })
    await screen.findByRole('heading', { name: 'CP1' })
    expect(screen.getByRole('heading', { name: 'CP2' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'CM2 B' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter une classe' })).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Rechercher une classe'), 'CP2')
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'CP1' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: 'CP2' })).toBeInTheDocument()
  })

  it('permet au SUPER_ADMIN de changer d’école via X-School-Id et purge le cache', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('superadmin@edumanage.test')

    const { queryClient } = renderApp(['/classrooms'])

    await screen.findByText(/Sélection d'école requise/i)
    const select = await screen.findByLabelText("Sélecteur d'école")
    await screen.findByRole('option', { name: '[DEMO] École Les Palmiers' })

    await user.selectOptions(select, '11111111-1111-4111-8111-111111111101')
    await screen.findByText('CM2 B')

    await user.selectOptions(select, '11111111-1111-4111-8111-111111111102')
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'CM2 B' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: 'CP1' })).toBeInTheDocument()
    // Vérifie qu'aucune clé de l'ancienne école ne reste dans le cache
    const keys = queryClient.getQueryCache().getAll().map((q) => JSON.stringify(q.queryKey))
    expect(keys.every((k) => !k.includes('11111111-1111-4111-8111-111111111101'))).toBe(true)
  })
})
