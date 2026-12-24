import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { DEMO_VALID_RESET_TOKEN } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

describe('Écoles (SUPER_ADMIN), Utilisateurs et Mot de passe oublié', () => {
  it('permet au SUPER_ADMIN de gérer les écoles (création, doublon 409, modification, activation) et refuse aux autres rôles', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('superadmin@edumanage.test')

    const { container, unmount } = renderApp(['/schools'])
    // Le nom de l'école est aussi dans la barre du haut : on attend d'abord la page elle-même
    await screen.findByLabelText('Filtrer par offre', {}, { timeout: 8000 })
    await screen.findByRole('region', { name: 'Liste des écoles' })
    expect(await axe(container)).toHaveNoViolations()

    // Filtres & sélection d'école
    await user.selectOptions(screen.getByLabelText('Filtrer par offre'), 'STANDARD')
    await screen.findByText('[DEMO] École Les Palmiers')
    await user.selectOptions(screen.getByLabelText('Filtrer par offre'), '')
    await user.type(screen.getByLabelText('Rechercher une école'), 'Horizon')
    await screen.findByText('[DEMO] École Horizon')
    await user.clear(screen.getByLabelText('Rechercher une école'))

    // Doublon 409 puis création valide
    await user.click(screen.getByRole('button', { name: 'Ajouter une école' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajouter une école' })
    fireEvent.change(within(dialog).getByLabelText("Nom de l'école"), {
      target: { value: '[DEMO] École Les Palmiers' },
    })
    await user.type(within(dialog).getByLabelText('Ville'), 'Douala')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => {
      expect(within(dialog).getAllByRole('alert')[0]).toHaveTextContent(/existe déjà/i)
    })

    await user.clear(within(dialog).getByLabelText("Nom de l'école"))
    await user.type(within(dialog).getByLabelText("Nom de l'école"), 'École Bilingue Espoir')
    await user.clear(within(dialog).getByLabelText('Ville'))
    await user.type(within(dialog).getByLabelText('Ville'), 'Bafoussam')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await screen.findByRole('row', { name: /École Bilingue Espoir/i })

    // Modification
    await user.click(screen.getByRole('button', { name: 'Modifier École Bilingue Espoir' }))
    const editDialog = screen.getByRole('dialog', { name: /Modifier École Bilingue Espoir/i })
    await user.clear(within(editDialog).getByLabelText('Ville'))
    await user.type(within(editDialog).getByLabelText('Ville'), 'Garoua')
    await user.click(within(editDialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('Garoua')

    // Désactivation + réactivation sur École Bilingue Espoir
    const espoirRow = screen.getByRole('row', { name: /École Bilingue Espoir/i })
    await user.click(within(espoirRow).getByRole('button', { name: 'Désactiver' }))
    const deactivateDialog = screen.getByRole('dialog', { name: "Désactiver l'école" })
    await user.click(within(deactivateDialog).getByRole('button', { name: 'Confirmer' }))

    await waitFor(() => {
      expect(within(screen.getByRole('row', { name: /École Bilingue Espoir/i })).getByText('Désactivée')).toBeInTheDocument()
    })

    // Filtre par statut puis réactivation & sélection
    await user.selectOptions(screen.getByLabelText('Filtrer par statut'), 'false')
    await screen.findByRole('row', { name: /École Bilingue Espoir/i })
    const inactiveRow = screen.getByRole('row', { name: /École Bilingue Espoir/i })
    await user.click(within(inactiveRow).getByRole('button', { name: 'Activer' }))
    const activateDialog = screen.getByRole('dialog', { name: "Activer l'école" })
    await user.click(within(activateDialog).getByRole('button', { name: 'Confirmer' }))
    await user.selectOptions(screen.getByLabelText('Filtrer par statut'), 'all')
    await waitFor(() => {
      expect(
        within(screen.getByRole('row', { name: /École Bilingue Espoir/i })).getByText('Active'),
      ).toBeInTheDocument()
    })
    const reactivatedRow = screen.getByRole('row', { name: /École Bilingue Espoir/i })
    await user.click(within(reactivatedRow).getByRole('button', { name: 'Sélectionner' }))
    await screen.findByRole('button', { name: 'Sélectionnée' })

    unmount()

    // SCHOOL_ADMIN refusé sur /schools
    seedMockSessionCookie('admin@ecole-demo-a.test')
    renderApp(['/schools'])
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Gestion des écoles' })).not.toBeInTheDocument()
    })
  })

  it('gère les utilisateurs dans Paramètres (invitation, reset, désactivation) et masque onglet aux enseignants', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const { container, unmount } = renderApp(['/settings?tab=users'])
    await screen.findByText('Utilisateurs de l’école', {}, { timeout: 8000 })
    await screen.findByText('Nadine Bisso')
    expect(await axe(container)).toHaveNoViolations()

    // Création utilisateur : SCHOOL_ADMIN ne peut pas choisir SCHOOL_ADMIN et aucun mot de passe n'est affiché
    await user.click(screen.getByRole('button', { name: 'Ajouter un utilisateur' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajouter un utilisateur' })
    const roleSelect = within(dialog).getByLabelText('Rôle') as HTMLSelectElement
    const optionValues = Array.from(roleSelect.options).map((o) => o.value)
    expect(optionValues).not.toContain('SCHOOL_ADMIN')
    expect(optionValues).toEqual(expect.arrayContaining(['TEACHER', 'PARENT', 'CASHIER']))

    await user.type(within(dialog).getByLabelText('Adresse e-mail'), 'marc.ondoa@ecole-demo-a.test')
    await user.type(within(dialog).getByLabelText('Prénom'), 'Marc')
    await user.type(within(dialog).getByLabelText('Nom'), 'Ondoa')
    await user.selectOptions(roleSelect, 'CASHIER')
    await user.click(within(dialog).getByRole('button', { name: /Créer et envoyer/i }))

    await screen.findByText(/Un lien d'invitation a été envoyé/i)
    await screen.findByText('Marc Ondoa')

    // Réinitialisation du mot de passe
    const marcRow = screen.getByRole('row', { name: /Marc Ondoa/i })
    await user.click(within(marcRow).getByRole('button', { name: 'Réinitialiser mot de passe' }))
    await screen.findByText(/Lien envoyé à marc\.ondoa@ecole-demo-a\.test/i)

    // Modification d'utilisateur
    await user.click(screen.getByRole('button', { name: 'Modifier Marc Ondoa' }))
    const editUserDialog = screen.getByRole('dialog', { name: /Modifier Marc Ondoa/i })
    await user.clear(within(editUserDialog).getByLabelText('Prénom'))
    await user.type(within(editUserDialog).getByLabelText('Prénom'), 'Marc-Antoine')
    await user.click(within(editUserDialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('Marc-Antoine Ondoa')

    // Désactivation puis filtres et réactivation
    const antoineRow = screen.getByRole('row', { name: /Marc-Antoine Ondoa/i })
    await user.click(within(antoineRow).getByRole('button', { name: 'Désactiver' }))
    const confirmDialog = screen.getByRole('dialog', { name: "Désactiver l'utilisateur" })
    await user.click(within(confirmDialog).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => {
      expect(within(screen.getByRole('row', { name: /Marc-Antoine Ondoa/i })).getByText('Désactivé')).toBeInTheDocument()
    })

    await user.selectOptions(screen.getByLabelText('Filtrer par rôle'), 'CASHIER')
    await user.selectOptions(screen.getByLabelText('Filtrer par état du compte'), 'false')
    await user.type(screen.getByLabelText('Rechercher un utilisateur'), 'Marc-Antoine')
    const disabledRow = await screen.findByRole('row', { name: /Marc-Antoine Ondoa/i })
    await user.click(within(disabledRow).getByRole('button', { name: 'Activer' }))
    const reactivateUserDialog = screen.getByRole('dialog', { name: "Activer l'utilisateur" })
    await user.click(within(reactivateUserDialog).getByRole('button', { name: 'Confirmer' }))
    await user.selectOptions(screen.getByLabelText('Filtrer par état du compte'), 'all')
    await waitFor(() => {
      expect(within(screen.getByRole('row', { name: /Marc-Antoine Ondoa/i })).getByText('Actif')).toBeInTheDocument()
    })

    unmount()

    // Sans droit sur l'école, /settings renvoie l'enseignant à son compte
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    renderApp(['/settings'])
    await screen.findByRole('heading', { name: 'Mon compte' }, { timeout: 4000 })
    expect(screen.queryByRole('tab', { name: 'Utilisateurs' })).not.toBeInTheDocument()
  })

  it('renvoie exactement le même message sur mot de passe oublié et confirme la réinitialisation', { timeout: 30000 }, async () => {
    const user = userEvent.setup()

    // E-mail existant
    const first = renderApp(['/forgot-password'])
    await screen.findByRole('heading', { name: 'Mot de passe oublié' }, { timeout: 8000 })
    expect(await axe(first.container)).toHaveNoViolations()
    await user.type(screen.getByLabelText('Adresse e-mail'), 'admin@ecole-demo-a.test')
    await user.click(screen.getByRole('button', { name: /Envoyer le lien/i }))
    const knownMsg = (await screen.findByRole('status')).textContent
    first.unmount()

    // E-mail inexistant -> réponse strictement identique
    const second = renderApp(['/forgot-password'])
    await screen.findByRole('heading', { name: 'Mot de passe oublié' })
    await user.type(screen.getByLabelText('Adresse e-mail'), 'inconnu@nullepart.test')
    await user.click(screen.getByRole('button', { name: /Envoyer le lien/i }))
    const unknownMsg = (await screen.findByRole('status')).textContent
    expect(unknownMsg).toBe(knownMsg)
    second.unmount()

    // Confirmation avec jeton invalide / non correspondance puis jeton valide
    const invalidReset = renderApp(['/reset-password'])
    await screen.findByRole('heading', { name: 'Nouveau mot de passe' })
    await user.type(screen.getByLabelText('Jeton de réinitialisation'), 'jeton-expire')
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'NouveauPass2026!')
    await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'AutrePass2026!')
    await user.click(screen.getByRole('button', { name: /Enregistrer le nouveau mot de passe/i }))
    await screen.findByText(/ne correspondent pas/i)
    await user.clear(screen.getByLabelText('Confirmer le nouveau mot de passe'))
    await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'NouveauPass2026!')
    await user.click(screen.getByRole('button', { name: /Enregistrer le nouveau mot de passe/i }))
    await screen.findByText(/invalide ou a expiré/i)
    invalidReset.unmount()

    // Confirmation avec jeton valide
    const resetRender = renderApp([`/reset-password?token=${DEMO_VALID_RESET_TOKEN}`])
    await screen.findByRole('heading', { name: 'Nouveau mot de passe' })
    expect(await axe(resetRender.container)).toHaveNoViolations()
    await user.click(screen.getByRole('button', { name: 'Afficher' }))
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'NouveauPass2026!')
    await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'NouveauPass2026!')
    await user.click(screen.getByRole('button', { name: /Enregistrer le nouveau mot de passe/i }))
    await screen.findByText(/Votre mot de passe a été réinitialisé/i)
  })
})
