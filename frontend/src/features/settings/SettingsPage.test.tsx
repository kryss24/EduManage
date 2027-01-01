import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

describe('Paramètres : Profil, Sécurité, Années scolaires et Niveaux', () => {
  it('affiche le profil en lecture seule, change le mot de passe et respecte axe', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const { container } = renderApp(['/account'])
    await screen.findByRole('heading', { name: 'Mon compte' })
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAttribute('readonly')
    expect(await axe(container)).toHaveNoViolations()

    // Onglet Sécurité (sans bascule 2FA)
    await user.click(screen.getByRole('tab', { name: 'Sécurité' }))
    expect(screen.queryByText(/2FA/i)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Mot de passe actuel'), 'DemoPassword2026!')
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'NouveauMotDePasse2027!')
    await user.type(
      screen.getByLabelText('Confirmer le nouveau mot de passe'),
      'NouveauMotDePasse2027!',
    )
    expect(screen.getByText(/Force du mot de passe/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mettre à jour le mot de passe' }))
    await screen.findByRole('heading', { name: 'Connexion' })
  })

  it('crée une année, génère les 6 séquences (avec erreur ciblée sur la ligne fautive), active et archive', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    renderApp(['/settings?tab=general'])
    await screen.findByText('2025-2026', {}, { timeout: 4000 })

    // L'année archivée 2024-2025 ne propose que la consultation de ses séquences
    expect(screen.getByText('Archivée')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Consulter' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Modifier' })).toHaveLength(1)

    // Créer 2026-2027 avec l'assistant, sans ses séquences
    await user.click(screen.getByRole('button', { name: 'Nouvelle année scolaire' }))
    await user.click(await screen.findByRole('radio', { name: 'Non, je les créerai plus tard' }))
    await user.click(screen.getByRole('tab', { name: '6. Mise en route' }))
    await user.click(await screen.findByRole('button', { name: 'Créer l’année 2026-2027' }))
    await screen.findByText('L’année 2026-2027 est créée.')

    // Ouvrir l'assistant des 6 séquences depuis la première année de la liste
    await screen.findByRole('cell', { name: '2026-2027' })
    const sequenceButtons = await screen.findAllByRole('button', { name: 'Séquences' })
    await user.click(sequenceButtons[0]!)
    await user.click(await screen.findByRole('button', { name: 'Générer les 6 séquences' }))

    const wizard = screen.getByRole('dialog', { name: /Générer les 6 séquences — 2026-2027/i })
    const validRanges = [
      ['2026-09-01', '2026-10-16'],
      ['2026-10-19', '2026-11-27'],
      // S3 volontairement en chevauchement avec S2 pour tester l'erreur sur la ligne S3
      ['2026-11-20', '2027-01-22'],
      ['2027-01-25', '2027-03-05'],
      ['2027-03-08', '2027-04-23'],
      ['2027-04-26', '2027-06-11'],
    ] as const

    for (let i = 0; i < 6; i += 1) {
      const [start, end] = validRanges[i]!
      await user.type(within(wizard).getByLabelText(`Début S${i + 1}`), start)
      await user.type(within(wizard).getByLabelText(`Fin S${i + 1}`), end)
    }

    await user.click(within(wizard).getByRole('button', { name: 'Générer' }))
    await waitFor(() => {
      expect(within(wizard).getByRole('alert')).toHaveTextContent(/séquence 3/i)
    })

    // Corriger S3 puis régénérer
    const s3Start = within(wizard).getByLabelText('Début S3')
    await user.clear(s3Start)
    await user.type(s3Start, '2026-11-30')
    await user.click(within(wizard).getByRole('button', { name: 'Générer' }))

    await screen.findByText('Séquences — 2026-2027')
    await screen.findByText('Séquence 6')

    // Activer 2026-2027 puis archiver 2025-2026
    await user.click(screen.getAllByRole('button', { name: 'Activer' })[0]!)
    await screen.findByText(/Année 2026-2027/)

    const archiveButtons = screen.getAllByRole('button', { name: 'Archiver' })
    const enabledArchiveBtn = archiveButtons.find((btn) => !btn.hasAttribute('disabled'))!
    await user.click(enabledArchiveBtn)
    const confirmModal = screen.getByRole('dialog', { name: "Archiver l'année scolaire" })
    await user.click(within(confirmModal).getByRole('button', { name: 'Confirmer' }))

    await waitFor(() => {
      expect(screen.getAllByText('Archivée').length).toBeGreaterThanOrEqual(2)
    })
  })

  it('gère le CRUD des niveaux et affiche 409 si des classes y sont rattachées', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    renderApp(['/settings?tab=general'])
    await screen.findByText('Niveaux scolaires')

    // Ajouter un niveau SIL
    await user.click(screen.getByRole('button', { name: 'Ajouter un niveau' }))
    const modal = screen.getByRole('dialog', { name: 'Ajouter un niveau' })
    await user.type(within(modal).getByLabelText('Nom du niveau'), 'SIL')
    await user.type(within(modal).getByLabelText('Ordre (optionnel)'), '10')
    await user.click(within(modal).getByRole('button', { name: 'Enregistrer' }))

    await screen.findByText('SIL')

    const levelsSection = screen.getByRole('region', { name: 'Niveaux scolaires' })

    // Modifier puis supprimer SIL (sans dépendances)
    const silRow = within(levelsSection).getByText('SIL').closest('tr')!
    await user.click(within(silRow).getByRole('button', { name: 'Modifier SIL' }))
    const editLevelModal = screen.getByRole('dialog', { name: 'Modifier le niveau SIL' })
    await user.clear(within(editLevelModal).getByLabelText('Nom du niveau'))
    await user.type(within(editLevelModal).getByLabelText('Nom du niveau'), 'SIL A')
    await user.click(within(editLevelModal).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('SIL A')

    const silARow = within(levelsSection).getByText('SIL A').closest('tr')!
    await user.click(within(silARow).getByRole('button', { name: 'Supprimer SIL A' }))
    const confirmSilDel = screen.getByRole('dialog', { name: 'Supprimer le niveau' })
    await user.click(within(confirmSilDel).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => {
      expect(screen.queryByText('SIL A')).not.toBeInTheDocument()
    })

    // Tentative de suppression d'un niveau utilisé (CP1) -> 409
    const cp1DeleteBtn = within(levelsSection).getByRole('button', { name: 'Supprimer CP1' })
    await user.click(cp1DeleteBtn)

    const confirmLevelDel = screen.getByRole('dialog', { name: 'Supprimer le niveau' })
    await user.click(within(confirmLevelDel).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => {
      expect(within(confirmLevelDel).getByRole('alert')).toHaveTextContent(
        /classes y sont rattachées/i,
      )
    })
  })
})
