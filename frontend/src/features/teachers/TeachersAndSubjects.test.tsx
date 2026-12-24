import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

describe('Enseignants, affectations, matières et confidentialité salaire', () => {
  it('gère les enseignants (sans date de naissance, salaire visible admin, 409 affectation/dépendances) et masque le salaire aux enseignants', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const { container, unmount } = renderApp(['/teachers'])
    await screen.findByText(/Solange/, {}, { timeout: 8000 })
    expect(screen.getByText('Salaire mensuel')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    // Ajout : vérifier l'absence de date de naissance et le 409 si section déjà affectée sur CP1
    await user.click(screen.getByRole('button', { name: 'Ajouter un enseignant' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajouter un enseignant' })
    expect(within(dialog).queryByLabelText(/naissance/i)).not.toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Prénom'), 'Luc')
    await user.type(within(dialog).getByLabelText('Nom'), 'Ewane')
    await user.type(within(dialog).getByLabelText('Adresse e-mail'), 'luc.ewane@ecole-demo-a.test')
    await user.type(within(dialog).getByLabelText(/Salaire mensuel/i), '175000')
    await user.click(within(dialog).getByLabelText('CP1'))
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        /possède déjà un enseignant affecté pour cette section/i,
      )
    })

    // Décoche CP1 et enregistre sans affectation
    await user.click(within(dialog).getByLabelText('CP1'))
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(/L'enseignant Luc Ewane a été ajouté/i)
    await screen.findByText('175 000 FCFA')

    // Filtre par section et recherche + modification
    await user.selectOptions(screen.getByLabelText('Filtrer par section linguistique'), 'FR')
    await user.type(screen.getByLabelText('Rechercher un enseignant'), 'Luc')
    await user.click(await screen.findByRole('button', { name: 'Modifier Luc Ewane' }))
    const editTeacherDialog = screen.getByRole('dialog', { name: /Modifier Luc Ewane/i })
    await user.clear(within(editTeacherDialog).getByLabelText(/Salaire mensuel/i))
    await user.type(within(editTeacherDialog).getByLabelText(/Salaire mensuel/i), '180000')
    await user.click(within(editTeacherDialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('180 000 FCFA')
    await user.clear(screen.getByLabelText('Rechercher un enseignant'))
    await user.selectOptions(screen.getByLabelText('Filtrer par section linguistique'), '')

    // Suppression autorisée sur Luc Ewane (aucune affectation)
    await user.click(screen.getByRole('button', { name: 'Supprimer Luc Ewane' }))
    const delLuc = screen.getByRole('dialog', { name: "Supprimer l'enseignant" })
    await user.click(within(delLuc).getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => {
      expect(screen.queryByText('luc.ewane@ecole-demo-a.test')).not.toBeInTheDocument()
    })

    // Suppression refusée 409 sur enseignant affecté (CP1)
    const busyRow = screen.getByText('enseignant.cp1.fr@ecole-demo-a.test').closest('tr')!
    await user.click(within(busyRow).getByRole('button', { name: /^Supprimer /i }))
    const delBusy = screen.getByRole('dialog', { name: "Supprimer l'enseignant" })
    await user.click(within(delBusy).getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => {
      expect(within(delBusy).getByRole('alert')).toHaveTextContent(
        /affectations, matières ou notes/i,
      )
    })

    unmount()

    // Enseignant connecté : lecture seule et AUCUNE mention de salaire
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    const teacherView = renderApp(['/teachers'])
    await screen.findAllByText(/Solange/i, {}, { timeout: 8000 })
    expect(screen.queryByText('Salaire mensuel')).not.toBeInTheDocument()
    expect(screen.queryByText(/FCFA/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter un enseignant' })).not.toBeInTheDocument()

    // Fiche détail enseignant : aucun salaire non plus
    await user.click(teacherView.getAllByRole('link', { name: 'Voir' })[0]!)
    await screen.findByRole('heading', { name: 'Coordonnées et informations' })
    expect(screen.queryByText('Salaire mensuel')).not.toBeInTheDocument()
    expect(screen.queryByText(/FCFA/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Classes affectées' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Matières attribuées' })).toBeInTheDocument()
  })

  it('active les sections Enseignants et Matières de la classe, gère ajout groupé et modification en place des coefficients', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const cm2b = mockDb.classrooms.find((c) => c.name === 'CM2 B')!
    const cm2bRender = renderApp([`/classrooms/${cm2b.id}`])
    await screen.findByRole('heading', { name: 'CM2 B' }, { timeout: 8000 })
    expect(screen.getByText('Incomplet')).toBeInTheDocument()

    // Affecte Solange Atangana (FR) et Daniel Tchatchoua (EN) à CM2 B
    await user.click(screen.getByRole('button', { name: 'Affecter un enseignant' }))
    const assignDialog1 = screen.getByRole('dialog', { name: /Affecter un enseignant à CM2 B/i })
    await user.selectOptions(
      within(assignDialog1).getByLabelText('Enseignant'),
      within(assignDialog1).getByRole('option', { name: /Solange Atangana/i }).getAttribute('value')!,
    )
    await user.click(within(assignDialog1).getByRole('button', { name: 'Affecter' }))
    await screen.findByText('Solange Atangana')

    await user.click(screen.getByRole('button', { name: 'Affecter un enseignant' }))
    const assignDialog2 = screen.getByRole('dialog', { name: /Affecter un enseignant à CM2 B/i })
    await user.selectOptions(
      within(assignDialog2).getByLabelText('Enseignant'),
      within(assignDialog2).getByRole('option', { name: /Daniel Tchatchoua/i }).getAttribute('value')!,
    )
    await user.click(within(assignDialog2).getByRole('button', { name: 'Affecter' }))
    await screen.findByText('Complet (FR + EN)')

    // Conflit 409 section déjà pourvue puis retrait d'un enseignant sans matière sur CM2 B et réaffectation
    await user.click(screen.getByRole('button', { name: 'Affecter un enseignant' }))
    const assignDialogConflict = screen.getByRole('dialog', { name: /Affecter un enseignant à CM2 B/i })
    await user.selectOptions(
      within(assignDialogConflict).getByLabelText('Enseignant'),
      within(assignDialogConflict).getByRole('option', { name: /Solange Atangana/i }).getAttribute('value')!,
    )
    await user.click(within(assignDialogConflict).getByRole('button', { name: 'Affecter' }))
    await within(assignDialogConflict).findByRole('alert')
    await user.click(within(assignDialogConflict).getByRole('button', { name: 'Annuler' }))
    cm2bRender.unmount()

    // Matières : ajout groupé sur CM2 B + modification en place du coefficient + suppression 409 sur CP1 Mathématiques
    const subjectsRender = renderApp(['/subjects'])
    await screen.findByRole('heading', { name: 'Gestion des matières' }, { timeout: 8000 })
    expect(await axe(subjectsRender.container)).toHaveNoViolations()

    // Toutes classes confondues : chaque matière n'apparaît qu'une fois, détail à l'ouverture
    expect(await screen.findAllByRole('rowheader', { name: 'English' })).toHaveLength(1)
    expect(screen.queryByLabelText('Modifier English (CP1)')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voir par classe : English' }))
    expect(screen.getByLabelText('Modifier English (CP1)')).toBeInTheDocument()
    expect(screen.getByLabelText('Coefficient de English (CM2)')).toBeInTheDocument()
    expect(await axe(subjectsRender.container)).toHaveNoViolations()
    await user.click(screen.getByRole('button', { name: 'Refermer : English' }))
    expect(screen.queryByLabelText('Modifier English (CP1)')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Filtrer par classe'), cm2b.id)
    await screen.findByText('Aucune matière trouvée')

    await user.click(screen.getAllByRole('button', { name: 'Ajout groupé' })[0]!)
    const bulkDialog = screen.getByRole('dialog', { name: 'Ajout groupé de matières' })
    expect(await axe(bulkDialog)).toHaveNoViolations()

    await user.type(within(bulkDialog).getByLabelText('Filtrer le catalogue'), 'Math')
    await user.click(within(bulkDialog).getByLabelText(/Mathématiques/i))
    await user.clear(within(bulkDialog).getByLabelText('Filtrer le catalogue'))
    await user.click(within(bulkDialog).getByLabelText(/English/i))
    await user.click(within(bulkDialog).getByRole('button', { name: /Ajouter la sélection \(2\)/i }))
    await screen.findByText('2 matières ajoutées à la classe.')
    await screen.findByText('Mathématiques')
    await screen.findByText('English')

    // Modification en place du coefficient (erreur < 1 puis valide)
    const coefInput = screen.getByLabelText('Coefficient de Mathématiques (CM2 B)')
    await user.clear(coefInput)
    await user.type(coefInput, '0')
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await screen.findByText(/entier supérieur ou égal à 1/i)
    await user.clear(coefInput)
    await user.type(coefInput, '4')
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await screen.findByText(/Coefficient de « Mathématiques » mis à jour \(4\)/i)

    // Ajout unitaire et modification/suppression sur CM2 B
    await user.click(screen.getByRole('button', { name: 'Ajouter une matière' }))
    const addSubjDialog = screen.getByRole('dialog', { name: 'Ajouter une matière' })
    await user.type(within(addSubjDialog).getByLabelText('Nom de la matière'), 'Arts plastiques')
    await user.selectOptions(
      within(addSubjDialog).getByLabelText(/Enseignant/i),
      within(addSubjDialog).getByRole('option', { name: /Solange Atangana/i }).getAttribute('value')!,
    )
    await user.click(within(addSubjDialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByRole('rowheader', { name: 'Arts plastiques' })

    await user.click(screen.getByLabelText('Modifier Arts plastiques (CM2 B)'))
    const editSubjDialog = screen.getByRole('dialog', { name: /Modifier Arts plastiques/i })
    await user.clear(within(editSubjDialog).getByLabelText('Nom de la matière'))
    await user.type(within(editSubjDialog).getByLabelText('Nom de la matière'), 'Musique')
    await user.click(within(editSubjDialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('Musique')

    await user.click(screen.getByLabelText('Supprimer Musique (CM2 B)'))
    const delMusicDialog = screen.getByRole('dialog', { name: 'Supprimer la matière' })
    await user.click(within(delMusicDialog).getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => {
      expect(screen.queryByText('Musique')).not.toBeInTheDocument()
    })

    await user.type(screen.getByLabelText('Rechercher une matière'), 'English')
    await screen.findByRole('rowheader', { name: 'English' })
    await user.clear(screen.getByLabelText('Rechercher une matière'))

    // Suppression refusée 409 sur Mathématiques (CP1) qui possède des notes
    const cp1 = mockDb.classrooms.find((c) => c.school === cm2b.school && c.name === 'CP1')!
    await user.selectOptions(screen.getByLabelText('Filtrer par classe'), cp1.id)
    await screen.findByLabelText('Supprimer Mathématiques (CP1)')
    await user.click(screen.getByLabelText('Supprimer Mathématiques (CP1)'))
    const delSubjDialog = screen.getByRole('dialog', { name: 'Supprimer la matière' })
    await user.click(within(delSubjDialog).getByRole('button', { name: 'Confirmer la suppression' }))
    await waitFor(() => {
      expect(within(delSubjDialog).getByRole('alert')).toHaveTextContent(/notes y sont déjà saisies/i)
    })

    subjectsRender.unmount()

    // Contrôle des droits : CAISSIER n'a pas accès à Élèves, Enseignants, Matières
    seedMockSessionCookie('caisse@ecole-demo-a.test')
    const cashierRender = renderApp(['/students'])
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Gestion des élèves' })).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('link', { name: 'Élèves' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Enseignants' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Matières' })).not.toBeInTheDocument()
    cashierRender.unmount()
  })
})
