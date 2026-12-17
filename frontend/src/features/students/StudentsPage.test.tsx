import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

describe('Élèves, inscriptions atomiques, tuteurs et validation de photo', () => {
  it('gère liste, filtres, création atomique, modification, 409 dépendances et axe sur /students', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const { container } = renderApp(['/students'])
    await screen.findByText('90 résultats', {}, { timeout: 8000 })
    expect(await axe(container)).toHaveNoViolations()

    // Pagination & filtre par classe
    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    await screen.findByText('Page 2 / 9')
    await user.selectOptions(screen.getByLabelText('Filtrer par classe'), screen.getByRole('option', { name: 'CP1' }).getAttribute('value')!)
    await screen.findByText('15 résultats')
    await user.selectOptions(screen.getByLabelText('Filtrer par classe'), '')
    await screen.findByText('90 résultats')

    // Création atomique (400 téléphone invalide + ajout/retrait 2e tuteur puis succès)
    await user.click(screen.getByRole('button', { name: 'Ajouter un élève' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajouter un élève' })
    expect(await axe(dialog)).toHaveNoViolations()

    await user.click(within(dialog).getByRole('button', { name: '+ Ajouter un tuteur' }))
    expect(within(dialog).getByText('Tuteur 2')).toBeInTheDocument()
    await user.click(within(dialog).getAllByRole('button', { name: 'Retirer' })[1]!)
    expect(within(dialog).queryByText('Tuteur 2')).not.toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Prénom'), 'Aline')
    await user.type(within(dialog).getByLabelText('Nom'), 'Ndongo')
    await user.type(within(dialog).getByLabelText('Date de naissance'), '2018-06-14')
    await user.selectOptions(within(dialog).getByLabelText('Sexe'), 'F')
    await user.type(within(dialog).getByLabelText('Nom du tuteur'), 'Ndongo')
    await user.type(within(dialog).getByLabelText('Téléphone du tuteur'), 'abc')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/8 et 15 chiffres/i)
    })

    await user.clear(within(dialog).getByLabelText('Téléphone du tuteur'))
    await user.type(within(dialog).getByLabelText('Téléphone du tuteur'), '+237 677889900')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await screen.findByText(/Aline Ndongo \(EDU-A-0091\) a été inscrit/i)

    // Recherche du nouvel élève & modification
    await user.type(screen.getByLabelText('Rechercher un élève'), 'EDU-A-0091')
    await screen.findByText('1 résultat')
    await user.click(screen.getByRole('button', { name: 'Modifier Aline Ndongo' }))
    const editDialog = screen.getByRole('dialog', { name: /Modifier Aline Ndongo/i })
    expect(within(editDialog).getByText('EDU-A-0091')).toBeInTheDocument()
    await user.clear(within(editDialog).getByLabelText('Prénom'))
    await user.type(within(editDialog).getByLabelText('Prénom'), 'Aline-Marie')
    await user.click(within(editDialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(/Ndongo Aline-Marie/i)

    // Suppression autorisée sur le nouvel élève
    await user.click(screen.getByRole('button', { name: 'Supprimer Aline-Marie Ndongo' }))
    const delDialog = screen.getByRole('dialog', { name: "Supprimer l'élève" })
    await user.click(within(delDialog).getByRole('button', { name: 'Confirmer la suppression' }))
    await screen.findByText('0 résultat')

    // Vérifie le 409 sur un élève existant avec dépendances (DEMO-A-0001)
    await user.clear(screen.getByLabelText('Rechercher un élève'))
    await user.type(screen.getByLabelText('Rechercher un élève'), 'DEMO-A-0001')
    await screen.findByText('DEMO-A-0001')
    await user.click(screen.getByRole('button', { name: /^Supprimer /i }))
    const conflictDialog = screen.getByRole('dialog', { name: "Supprimer l'élève" })
    await user.click(within(conflictDialog).getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => {
      expect(within(conflictDialog).getByRole('alert')).toHaveTextContent(
        /notes, paiements ou inscriptions/i,
      )
    })
    await user.click(within(conflictDialog).getByRole('button', { name: 'Annuler' }))

    // Import Excel en masse d'élèves depuis StudentsPage
    await user.clear(screen.getByLabelText('Rechercher un élève'))
    await user.click(screen.getByRole('button', { name: 'Importer (Excel)' }))
    const importDialog = screen.getByRole('dialog', { name: 'Importer des élèves (Excel)' })
    const csvPayload = [
      'Prénom *;Nom *;Date de naissance *;Sexe *;Classe *;Nom du tuteur *;Téléphone du tuteur *',
      'Brice;Tchinda;14/06/2018;M;CP1;Tchinda;+237 677223344',
    ].join('\n')
    const csvFile = new File([csvPayload], 'eleves.csv', { type: 'text/csv' })
    fireEvent.change(within(importDialog).getByLabelText(/importer le fichier complété/i), {
      target: { files: [csvFile] },
    })
    await within(importDialog).findByText(/1 ligne valide/i)
    await user.click(within(importDialog).getByRole('button', { name: /importer \(1\)/i }))
    await within(importDialog).findByText(/1 élément importé avec succès/i)
    await user.click(within(importDialog).getByRole('button', { name: 'Fermer' }))
    await screen.findByText(/1 élève inscrit avec succès/i)
  })

  it('affiche la fiche profil élève, gère les tuteurs (409 dernier tuteur) et valide la photo PNG/JPG côté client et serveur', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    // Accès à l'élève DEMO-A-0001 via /students
    const { unmount } = renderApp(['/students'])
    await screen.findByText('90 résultats', {}, { timeout: 8000 })
    await user.type(screen.getByLabelText('Rechercher un élève'), 'DEMO-A-0001')
    await screen.findByText('DEMO-A-0001')
    const firstLink = screen.getAllByRole('link', { name: 'Voir' })[0]!
    await user.click(firstLink)

    await screen.findByRole('heading', { name: 'Profil et scolarité' })
    expect(screen.getByRole('heading', { name: 'Parents / Tuteurs' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Relevé de notes' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Évolution des notes par séquence' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Enseignant Français/i)).toBeInTheDocument()
    expect(screen.getByText(/Enseignant Anglais/i)).toBeInTheDocument()

    // Upload photo : rejet fichier falsifié puis fichier > 2 Mo puis PNG authentique
    await user.click(screen.getByRole('button', { name: 'Mettre à jour la photo' }))
    const photoDialog = screen.getByRole('dialog', { name: /Photo de/i })
    const fileInput = within(photoDialog).getByLabelText(/Déposez une image/i, {
      selector: 'input',
    }) as HTMLInputElement

    const spoofedPng = new File(['<script>alert(1)</script>'], 'fake.png', { type: 'image/png' })
    fireEvent.change(fileInput, { target: { files: [spoofedPng] } })
    await within(photoDialog).findByText(/ne correspond pas à une image PNG ou JPG valide/i)

    const oversized = new File([new Uint8Array(2 * 1024 * 1024 + 5)], 'big.png', {
      type: 'image/png',
    })
    fireEvent.change(fileInput, { target: { files: [oversized] } })
    await within(photoDialog).findByText(/dépasse la taille maximale autorisée de 2 Mo/i)

    const validPngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01])
    const validPng = new File([validPngBytes], 'portrait.png', { type: 'image/png' })
    fireEvent.change(fileInput, { target: { files: [validPng] } })
    await within(photoDialog).findByText(/portrait\.png/)
    await user.click(within(photoDialog).getByRole('button', { name: 'Enregistrer la photo' }))
    await screen.findByText(/a été enregistrée/i, {}, { timeout: 5000 })

    // Suppression de la photo existante
    await user.click(screen.getByRole('button', { name: 'Mettre à jour la photo' }))
    const photoDialog2 = screen.getByRole('dialog', { name: /Photo de/i })
    await user.click(within(photoDialog2).getByRole('button', { name: 'Supprimer la photo' }))
    await screen.findByText(/a été supprimée/i, {}, { timeout: 4000 })

    // Gestion tuteurs : tentative de détacher le dernier tuteur -> 409, puis rattachement (existant) -> détachement OK
    await user.click(screen.getByRole('button', { name: 'Détacher' }))
    await screen.findByText(/conserver au moins un tuteur rattaché/i, {}, { timeout: 4000 })

    await user.click(screen.getByRole('button', { name: 'Rattacher un tuteur' }))
    const guardianDialog = screen.getByRole('dialog', { name: 'Rattacher un tuteur' })
    await user.click(within(guardianDialog).getByRole('button', { name: 'Tuteur existant' }))
    await within(guardianDialog).findByLabelText(/Sélectionner un tuteur/i)
    await user.click(within(guardianDialog).getByRole('button', { name: 'Nouveau tuteur' }))
    await user.type(within(guardianDialog).getByLabelText('Prénom'), 'Hélène')
    await user.type(within(guardianDialog).getByLabelText('Nom'), 'Ngo')
    await user.type(within(guardianDialog).getByLabelText('Téléphone'), '+237 699112233')
    await user.click(within(guardianDialog).getByRole('button', { name: 'Rattacher' }))
    await screen.findByText(/Hélène Ngo/, {}, { timeout: 4000 })

    const detachButtons = screen.getAllByRole('button', { name: 'Détacher' })
    await user.click(detachButtons[detachButtons.length - 1]!)
    await screen.findByText(/a été détaché/i, {}, { timeout: 4000 })

    unmount()

    // Enseignant : lecture seule limitée à ses classes (30 élèves pour CP1 + CP2)
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    renderApp(['/students'])
    await screen.findByText('30 résultats', {}, { timeout: 8000 })
    expect(screen.queryByRole('button', { name: 'Ajouter un élève' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Importer (Excel)' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Modifier /i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Supprimer /i })).not.toBeInTheDocument()
  })
})
