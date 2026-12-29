import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { formatFcfaInWords } from '../../utils/formatters'

describe('PDF, Salaires et Rapports financiers (F5)', () => {
  it('télécharge les reçus/bulletins PDF (succès, 409 non publié, erreur réseau, révocation URL objet) et export groupé asynchrone', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:mock-f5-url')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})

    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const cp1Enrollment = mockDb.enrollments.find((e) => e.classroom === cp1.id)!
    const seq1 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 1)!
    const seq6 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 6)!

    // Fiche élève : téléchargement bulletin publié (seq1 -> OK) puis non publié (seq6 -> 409)
    const studentView = renderApp([`/students/${cp1Enrollment.student}`])
    await screen.findByRole('heading', { name: 'Relevé de notes' })
    const seqSelect = screen.getByLabelText('Séquence')
    await within(seqSelect).findByRole('option', { name: 'Séquence 1' })

    await user.selectOptions(seqSelect, seq1.id)
    await user.click(screen.getByRole('button', { name: 'Télécharger le bulletin (PDF)' }))

    await waitFor(() => {
      expect(createObjectURLSpy).toHaveBeenCalledTimes(1)
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-f5-url')
    })

    await user.selectOptions(seqSelect, seq6.id)
    await user.click(screen.getByRole('button', { name: 'Télécharger le bulletin (PDF)' }))
    await screen.findByText(/publication définitive des notes/i)

    // Erreur réseau sur téléchargement PDF
    server.use(
      http.get('/api/students/:studentId/report-card.pdf', () => HttpResponse.error()),
    )
    await user.selectOptions(seqSelect, seq1.id)
    await user.click(screen.getByRole('button', { name: 'Télécharger le bulletin (PDF)' }))
    await screen.findByText(/Erreur réseau/i)
    server.resetHandlers()
    studentView.unmount()

    // Fiche classe (p.17) : taux de réussite + export groupé asynchrone avec barre de progression et reprise sur erreur
    const classView = renderApp([`/classrooms/${cp1.id}`])
    await screen.findByRole('heading', { name: 'Classement' })
    const classSeqSelect = screen.getByLabelText('Séquence de la classe')
    await within(classSeqSelect).findByRole('option', { name: 'Séquence 1' })
    await user.selectOptions(classSeqSelect, seq1.id)
    await screen.findByText(/Taux de réussite/i)

    // Simule une erreur temporaire au 1er poll puis reprise
    let pollAttempts = 0
    server.use(
      http.get('/api/documents/exports/:jobId/', async ({ params }) => {
        pollAttempts += 1
        if (pollAttempts === 1) {
          return HttpResponse.json({ detail: 'Erreur temporaire réseau' }, { status: 500 })
        }
        const jobId = String(params.jobId)
        return HttpResponse.json({
          job_id: jobId,
          classroom: cp1.id,
          classroom_name: cp1.name,
          sequence: seq1.id,
          sequence_number: 1,
          status: 'COMPLETED',
          progress: 100,
          total_students: 15,
          processed_students: 15,
          filename: 'bulletins-cp1-seq1.pdf',
          download_url: `/documents/exports/${jobId}/download/`,
          error: null,
        })
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Exporter les bulletins (PDF)' }))
    const retryBtn = await screen.findByRole('button', { name: 'Reprendre' })
    await user.click(retryBtn)

    await waitFor(() => {
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
    })

    server.resetHandlers()
    const createdJobId = Array.from(mockDb.documentExportJobs.keys())[0]!
    mockDb.documentExportJobs.get(createdJobId)!.status = 'COMPLETED'
    mockDb.documentExportJobs.get(createdJobId)!.progress = 100
    mockDb.documentExportJobs.get(createdJobId)!.filename = 'bulletins-cp1-seq1.pdf'

    // Télécharge l'archive générée puis teste le bouton Télécharger le PDF du reçu (F4)
    const dlArchiveBtn = await screen.findByRole('button', { name: 'Télécharger l’archive' })
    await user.click(dlArchiveBtn)
    await waitFor(() => {
      expect(createObjectURLSpy).toHaveBeenCalledTimes(2)
    })
    classView.unmount()

    const financeView = renderApp(['/finance'])
    await screen.findByRole('heading', { name: 'Centre financier' })
    const receiptBtns = await screen.findAllByRole('button', { name: 'Reçu' })
    await user.click(receiptBtns[0]!)
    const receiptDialog = await screen.findByRole('dialog', { name: /Reçu de paiement EDU-/i })
    expect(within(receiptDialog).getByText(/Reçu de scolarité/i)).toBeInTheDocument()
    expect(
      within(receiptDialog).getByText(/Arrêté le présent reçu à la somme de/i),
    ).toBeInTheDocument()
    expect(within(receiptDialog).getByText('Le caissier')).toBeInTheDocument()
    expect(formatFcfaInWords(50000)).toBe('Cinquante mille francs CFA')
    expect(formatFcfaInWords(80000)).toBe('Quatre-vingt mille francs CFA')
    expect(formatFcfaInWords(200)).toBe('Deux cents francs CFA')
    expect(formatFcfaInWords(145071)).toBe('Cent quarante-cinq mille soixante-et-onze francs CFA')
    expect(await axe(receiptDialog)).toHaveNoViolations()
    await user.click(within(receiptDialog).getByRole('button', { name: 'Télécharger le PDF' }))
    await waitFor(() => {
      expect(createObjectURLSpy).toHaveBeenCalledTimes(3)
    })
    financeView.unmount()

    createObjectURLSpy.mockRestore()
    revokeObjectURLSpy.mockRestore()
  })

  it('gère les salaires (caissier, sorties en finance, 403 enseignant) et les rapports financiers avec export CSV', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('caisse@ecole-demo-a.test')

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:mock-csv-url')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})

    const { container } = renderApp(['/finance'])
    await screen.findByRole('heading', { name: 'Centre financier' })

    // Onglet Salaires : filtres statut/recherche + paiement d'un enseignant non payé puis vérification dans les Sorties
    await user.click(screen.getByRole('tab', { name: 'Salaires' }))
    await screen.findByRole('heading', { name: /État des salaires/i })
    expect(await axe(container)).toHaveNoViolations()

    await user.selectOptions(screen.getByLabelText('Statut'), 'PAID')
    await user.selectOptions(screen.getByLabelText('Statut'), 'UNPAID')
    await user.type(screen.getByLabelText('Rechercher un enseignant'), 'test')
    await user.clear(screen.getByLabelText('Rechercher un enseignant'))

    const payButtons = await screen.findAllByRole('button', { name: 'Payer le salaire' })
    expect(payButtons.length).toBeGreaterThan(0)
    await user.click(payButtons[0]!)

    const payModal = await screen.findByRole('dialog', { name: /Payer le salaire/i })
    await user.selectOptions(within(payModal).getByLabelText('Mode de règlement'), 'BANK_TRANSFER')
    await user.clear(within(payModal).getByLabelText('Note (facultative)'))
    await user.type(within(payModal).getByLabelText('Note (facultative)'), 'Virement mensuel')
    await user.click(within(payModal).getByRole('button', { name: 'Confirmer le paiement' }))
    await screen.findByText(/Salaire payé pour/i)

    // Historique d'un enseignant : tous ses mois, et uniquement ses versements
    const paidTeacher = mockDb.salaryPayments[0]!
    const teacher = mockDb.teachers.find((t) => t.id === paidTeacher.teacher)!
    mockDb.salaryPayments.push({
      ...paidTeacher,
      id: 'b1000000-0000-4000-8000-000000000099',
      reference: 'SAL-2024-000099',
      month: '2024-10',
    })
    const teacherPayments = mockDb.salaryPayments.filter((p) => p.teacher === teacher.id)
    await user.selectOptions(screen.getByLabelText('Statut'), '')
    await user.click(
      await screen.findByRole('button', {
        name: `Historique de ${teacher.first_name} ${teacher.last_name}`,
      }),
    )
    const historyModal = await screen.findByRole('dialog', { name: /Historique des salaires/i })
    await within(historyModal).findByText('2024-10')
    expect(within(historyModal).getByText(paidTeacher.month)).toBeInTheDocument()
    // Douze lignes par page, sous l'en-tête
    expect(within(historyModal).getAllByRole('row')).toHaveLength(
      Math.min(teacherPayments.length, 12) + 1,
    )
    expect(await axe(historyModal)).toHaveNoViolations()
    await user.click(within(historyModal).getByRole('button', { name: 'Fermer la fenêtre' }))

    // Vérifie que la sortie apparaît dans le Centre financier avec filtre Flux = Sorties
    await user.click(screen.getByRole('tab', { name: 'Centre financier' }))
    await user.selectOptions(screen.getByLabelText('Flux'), 'EXPENSE')
    expect((await screen.findAllByText('Sortie')).length).toBeGreaterThan(0)

    // Onglet Rapports financiers : graphique + filtres classe/tranche/retard + export CSV
    await user.click(screen.getByRole('tab', { name: 'Rapports financiers' }))
    await screen.findByRole('heading', { name: 'Taux de recouvrement par classe' })
    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    await user.selectOptions(screen.getByLabelText('Classe'), cp1.id)
    await user.selectOptions(screen.getByLabelText('Tranche non soldée'), 'Inscription')
    await user.selectOptions(screen.getByLabelText('Tranche non soldée'), '')
    await user.click(screen.getByLabelText('En retard uniquement'))
    await user.click(screen.getByRole('button', { name: 'Exporter en CSV' }))

    await waitFor(() => {
      expect(createObjectURLSpy).toHaveBeenCalled()
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-csv-url')
    })

    // État vide soigné sur recherche sans résultat
    await user.type(screen.getByLabelText('Rechercher un élève'), 'ZZZ-INEXISTANT-999')
    await screen.findByText('Aucun impayé pour cette sélection')

    // Droits : un enseignant reçoit 403 sur /api/salaries/teachers/ et /api/reports/recovery/
    const teacherAuth = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'enseignant.cp1.fr@ecole-demo-a.test',
        password: 'DemoPassword2026!',
      }),
    })
    const teacherJson = (await teacherAuth.json()) as { access: string }
    const headers = { Authorization: `Bearer ${teacherJson.access}` }
    expect((await fetch('/api/salaries/teachers/', { headers })).status).toBe(403)
    expect((await fetch('/api/reports/recovery/', { headers })).status).toBe(403)

    createObjectURLSpy.mockRestore()
    revokeObjectURLSpy.mockRestore()
  })
})
