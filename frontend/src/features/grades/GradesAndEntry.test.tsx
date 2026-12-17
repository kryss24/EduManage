import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { buildXlsxBytes } from '../../utils/excel'
import { GRADES_IMPORT_TEMPLATE } from './excelTemplate'

describe('Espace enseignant, grille de saisie des notes et fiches notes/graphiques', () => {
  it('permet à un enseignant de saisir au clavier, gère bornes, décimales, enregistrement partiel, double envoi et alerte de sortie', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')

    const { container } = renderApp(['/grades'])
    await screen.findByRole('heading', { name: 'Gestion des notes' })

    // L'enseignant FR de CP1/CP2 voit ses matières (Mathématiques) mais pas English (enseignant EN)
    await screen.findAllByText('Mathématiques')
    expect(screen.queryByText('English')).not.toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    // Ouvre la grille de saisie pour CP1 Mathématiques (Séquence 3 partielle : 8/15 notes)
    const entryLinks = screen.getAllByRole('link', { name: /Saisir les notes/i })
    await user.click(entryLinks[0]!)

    await screen.findByRole('heading', { name: /Saisie des notes — Mathématiques/i })
    await screen.findByText(/8 \/ 15 notes saisies/i)

    const gradeInputs = screen.getAllByLabelText(/^Note de /i) as HTMLInputElement[]
    expect(gradeInputs.length).toBe(15)

    // Navigation clavier (flèche bas, Entrée, flèche haut)
    gradeInputs[8]!.focus()
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(gradeInputs[9])
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(gradeInputs[10])
    await user.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(gradeInputs[9])

    // Saisie décimale française (virgule) sur ligne 9 + note invalide hors bornes sur ligne 10
    await user.clear(gradeInputs[8]!)
    await user.type(gradeInputs[8]!, '15,5')

    await user.clear(gradeInputs[9]!)
    await user.type(gradeInputs[9]!, '22')
    expect(await screen.findByText(/comprise entre 0 et 20/i)).toBeInTheDocument()

    // Saisie au pas invalide -> erreur sur la ligne
    await user.clear(gradeInputs[9]!)
    await user.type(gradeInputs[9]!, '14,3')
    expect(
      await screen.findByText(/La note doit respecter un pas de 0,25/i),
    ).toBeInTheDocument()

    // Enregistrement partiel : la ligne valide (15,5) est enregistrée pendant que la ligne 14,3 reste en erreur et modifiable
    let putCount = 0
    server.use(
      http.put('/api/grades/grid/', async ({ request }) => {
        putCount += 1
        const payload = (await request.clone().json()) as {
          subject: string
          sequence: string
          grades: Array<{ student: string }>
        }
        // Laisse passer le premier envoi pour vérifier la vraie logique handler après un petit délai
        await new Promise((r) => setTimeout(r, 40))
        return HttpResponse.json({
          subject: payload.subject,
          sequence: payload.sequence,
          saved_count: 1,
          error_count: 0,
          graded_count: 9,
          total_students: 15,
          entry_status: 'PARTIAL',
          class_average: 13.9,
          average_is_provisional: true,
          results: [
            {
              student: payload.grades[0]!.student,
              status: 'saved',
              value: 15.5,
            },
          ],
        })
      }),
    )

    const saveButtons = screen.getAllByRole('button', { name: 'Enregistrer' })
    // Double clic rapide -> un seul envoi grâce au verrou
    await Promise.all([user.click(saveButtons[0]!), user.click(saveButtons[0]!)])

    await waitFor(() => {
      expect(putCount).toBe(1)
    })
    await screen.findByText(/1 note\(s\) enregistrée\(s\), mais 1 ligne\(s\) reste\(nt\) en erreur/i)

    // Ligne invalide encore modifiée -> bloque la navigation avec alerte de sortie
    await user.click(screen.getByRole('button', { name: /← Retour aux notes/i }))
    const confirmModal = await screen.findByRole('dialog', {
      name: 'Modifications non enregistrées',
    })
    await user.click(within(confirmModal).getByRole('button', { name: 'Rester sur la grille' }))

    // Correction de la note invalide et retour propre après sauvegarde réelle
    server.resetHandlers()
    await user.clear(gradeInputs[9]!)
    await user.type(gradeInputs[9]!, '13,25')
    await user.click(saveButtons[0]!)
    await screen.findByText(/enregistrée avec succès/i)

    await user.click(screen.getByRole('button', { name: /← Retour aux notes/i }))
    await screen.findByRole('heading', { name: 'Gestion des notes' })

    // Consultation des notes enregistrées (p.40) + filtres classe, séquence, matière et recherche
    await user.click(screen.getByRole('button', { name: 'Notes enregistrées' }))
    await screen.findByText(/Notes enregistrées \(/i)
    expect(screen.getByText(/Seuil provisoire 10\/20/i)).toBeInTheDocument()

    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const seq1 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 1)!
    const mathSubj = mockDb.subjects.find(
      (s) => s.classroom === cp1.id && s.name === 'Mathématiques',
    )!
    await user.selectOptions(screen.getByLabelText('Classe'), cp1.id)
    await user.selectOptions(screen.getByLabelText(/Séquence/i), seq1.id)
    const subjectSelect = screen.getByLabelText('Matière')
    await within(subjectSelect).findByRole('option', { name: /Mathématiques/i })
    await user.selectOptions(subjectSelect, mathSubj.id)
    await user.type(screen.getByLabelText(/Rechercher élève/i), 'DEMO-A')
    await screen.findAllByText('Mathématiques')
  })

  it('gère la recherche élève, le changement de séquence, l’import Excel de notes et le départ volontaire', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const seq3 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 3)!
    const seq1 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 1)!
    const mathSubj = mockDb.subjects.find(
      (s) => s.classroom === cp1.id && s.name === 'Mathématiques',
    )!
    const cp1Enrollment = mockDb.enrollments.find((e) => e.classroom === cp1.id)!
    const firstStudent = mockDb.students.find((s) => s.id === cp1Enrollment.student)!

    renderApp([`/grades/entry?subject=${mathSubj.id}&sequence=${seq3.id}`])
    await screen.findByRole('heading', { name: /Saisie des notes — Mathématiques/i })

    // Import Excel de notes sur la grille via ExcelImportModal partagé
    await user.click(screen.getByRole('button', { name: 'Importer (Excel)' }))
    const importDialog = await screen.findByRole('dialog', {
      name: /Importer des notes — Mathématiques/i,
    })
    const xlsxBytes = buildXlsxBytes({
      ...GRADES_IMPORT_TEMPLATE,
      sampleRows: [{ matricule: firstStudent.matricule, note: '17,5' }],
    })
    await user.upload(
      within(importDialog).getByLabelText(/Importer le fichier complété/i),
      new File([new Uint8Array(xlsxBytes)], 'notes.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    )
    await within(importDialog).findByText(/17,5 \/ 20/i)
    await user.click(within(importDialog).getByRole('button', { name: /^Importer /i }))
    await within(importDialog).findByText(/1 élément importé avec succès/i)
    await user.click(within(importDialog).getByRole('button', { name: 'Fermer' }))

    // Recherche élève + effacement rapide + annulation puis départ sur changement de séquence
    await user.type(screen.getByLabelText('Rechercher un élève'), firstStudent.matricule)
    const filteredInputs = screen.getAllByLabelText(/^Note de /i)
    expect(filteredInputs).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /^Effacer la note/i }))

    await user.selectOptions(screen.getByLabelText(/Séquence/i), seq1.id)
    const leaveModal = await screen.findByRole('dialog', {
      name: 'Modifications non enregistrées',
    })
    await user.click(within(leaveModal).getByRole('button', { name: 'Quitter sans enregistrer' }))
    await screen.findByText(/15 \/ 15 notes saisies/i)
  })

  it('refuse 403 à un enseignant sur la matière d’un autre enseignant', async () => {
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const englishSubject = mockDb.subjects.find(
      (s) => s.classroom === cp1.id && s.name === 'English',
    )!
    const seq1 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 1)!

    renderApp([`/grades/entry?subject=${englishSubject.id}&sequence=${seq1.id}`])
    await screen.findByText(/propres matières/i)
  })

  it('affiche les notes, le graphique avec alternative tableau sur la fiche élève et le classement conditionnel en classe', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const cp1Enrollment = mockDb.enrollments.find((e) => e.classroom === cp1.id)!

    // Fiche élève (p.9) + graphique + bascule vers tableau accessible
    const { container } = renderApp([`/students/${cp1Enrollment.student}`])
    await screen.findByRole('heading', { name: 'Relevé de notes' })
    await screen.findByRole('heading', { name: 'Évolution des notes par séquence' })

    expect(await axe(container)).toHaveNoViolations()

    await user.click(screen.getByRole('button', { name: 'Afficher en tableau' }))
    await screen.findByRole('table', { name: 'Évolution des notes par séquence' })
    expect(screen.getAllByText(/Séq\. 1/i).length).toBeGreaterThan(0)

    // Détail classe : masque Moyenne et Rang si l'API ne les fournit pas encore
    server.use(
      http.get('/api/classrooms/:id/grades-summary/', ({ params }) =>
        HttpResponse.json({
          classroom: params.id,
          sequence: null,
          average_is_provisional: true,
          students: [
            {
              student_id: cp1Enrollment.student,
              matricule: 'DEMO-A-0001',
              first_name: 'Jean',
              last_name: 'Nkomo',
              average: null,
              rank: null,
              graded_subjects_count: 5,
              total_subjects_count: 10,
            },
          ],
          evolution: [],
        }),
      ),
    )

    renderApp([`/classrooms/${cp1.id}`])
    await screen.findByRole('heading', { name: 'Classement' })
    await screen.findByText(/Nkomo Jean/i)
    expect(screen.queryByRole('columnheader', { name: 'Rang' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Moyenne' })).not.toBeInTheDocument()
  })
})
