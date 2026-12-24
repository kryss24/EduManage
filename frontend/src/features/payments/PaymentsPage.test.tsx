import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { SCHOOL_B_ID } from '../../mocks/seed'

describe('Centre financier, paiements idempotents, reçus et annulations (/finance)', () => {
  it('permet au caissier d’encaisser (partiel, solde, contrôle plafond, anti-doublon, reçu), sans accès à /grades ni annulation', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('caisse@ecole-demo-a.test')

    // Vérifie que le caissier ne voit pas Notes dans le menu et se voit refuser /grades
    const gradesCheck = renderApp(['/grades'])
    await screen.findByText(/Accès non autorisé/i)
    gradesCheck.unmount()

    const { container } = renderApp(['/finance'])
    await screen.findByRole('heading', { name: 'Centre financier' })
    expect(screen.queryByRole('link', { name: /^Notes$/i })).not.toBeInTheDocument()

    // Cartes du centre financier (F4 + sorties salaires F5)
    await screen.findByText('Encaissements du jour')
    expect(screen.getByText('Encaissements du mois')).toBeInTheDocument()
    expect(screen.getByText('Sorties salaires du mois')).toBeInTheDocument()
    expect(screen.getByText('Taux de recouvrement')).toBeInTheDocument()

    // Le caissier n'a pas de bouton Annuler
    await screen.findAllByRole('button', { name: 'Reçu' }, { timeout: 3000 })
    expect(screen.queryByRole('button', { name: /^Annuler$/i })).not.toBeInTheDocument()

    expect(await axe(container)).toHaveNoViolations()

    // Filtres du Centre financier + consultation/impression reçu + accès rapide Fiche
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {})
    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    // Le paiement annulé initial est visible avec son motif
    await user.selectOptions(screen.getByLabelText('Statut'), 'CANCELLED')
    await screen.findByText(/Erreur de saisie caisse corrigée/i)
    expect(screen.queryByRole('button', { name: /^Annuler$/i })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Statut'), '')
    await user.selectOptions(screen.getByLabelText('Classe'), cp1.id)
    await user.type(screen.getByLabelText('Rechercher élève / reçu'), 'EDU-')
    const receiptRowBtns = await screen.findAllByRole('button', { name: 'Reçu' })
    await user.click(receiptRowBtns[0]!)
    const rowReceiptModal = await screen.findByRole('dialog', { name: /Reçu de paiement EDU-/i })
    await user.click(within(rowReceiptModal).getByRole('button', { name: 'Imprimer le reçu' }))
    expect(printSpy).toHaveBeenCalledTimes(1)
    await user.click(within(rowReceiptModal).getByRole('button', { name: 'Fermer' }))
    printSpy.mockRestore()

    await user.clear(screen.getByLabelText('Rechercher élève / reçu'))
    const ficheBtns = await screen.findAllByRole('button', { name: 'Fiche' })
    await user.click(ficheBtns[0]!)

    // Bascule sur Pensions & Encaissements + filtres classe/statut
    await screen.findByLabelText('État de pension')
    const tuitionClassSelect = screen.getByLabelText('Classe')
    await within(tuitionClassSelect).findByRole('option', { name: 'CP1' })
    await user.selectOptions(screen.getByLabelText('État de pension'), 'PAID')
    await user.selectOptions(screen.getByLabelText('État de pension'), '')
    await user.selectOptions(tuitionClassSelect, cp1.id)
    const cp1Enrollments = mockDb.enrollments.filter((e) => e.classroom === cp1.id)
    const thirdStudent = mockDb.students.find((s) => s.id === cp1Enrollments[2]!.student)!

    await user.type(screen.getByLabelText('Rechercher un élève'), thirdStudent.matricule)
    await screen.findByRole('heading', {
      name: `Fiche pension — ${thirdStudent.first_name} ${thirdStudent.last_name}`,
    })

    // Enregistrement d'un paiement trop élevé -> refus client immédiat
    await user.click(screen.getByRole('button', { name: 'Enregistrer un paiement' }))
    const modal = await screen.findByRole('dialog', {
      name: `Enregistrer un paiement — ${thirdStudent.first_name} ${thirdStudent.last_name}`,
    })

    const amountInput = within(modal).getByLabelText('Montant à encaisser (FCFA)')
    await user.type(amountInput, '80000')
    await within(modal).findByText(/Montant maximal autorisé/i)
    const submitBtn = within(modal).getByRole('button', { name: 'Confirmer l’encaissement' })
    expect(submitBtn).toBeDisabled()

    // Paiement partiel de 25 000 FCFA avec double-clic rapide -> 1 seule requête envoyée avec Idempotency-Key
    let postCount = 0
    let seenIdempotencyKey: string | null = null
    const originalLength = mockDb.payments.length

    server.use(
      http.post('/api/payments/', async ({ request, cookies }) => {
        void cookies
        postCount += 1
        seenIdempotencyKey = request.headers.get('Idempotency-Key')
        await new Promise((r) => setTimeout(r, 40))
        return HttpResponse.json(
          {
            id: 'd0000000-0000-4000-8000-999999999901',
            receipt_number: 'EDU-2026-000777',
            school: cp1.school,
            academic_year: cp1.academic_year,
            academic_year_label: '2025-2026',
            student: thirdStudent.id,
            student_matricule: thirdStudent.matricule,
            student_name: `${thirdStudent.first_name} ${thirdStudent.last_name}`,
            classroom: cp1.id,
            classroom_name: cp1.name,
            installment: 'inst-mock',
            installment_label: 'Tranche 1',
            amount: 25000,
            payment_method: 'CASH',
            note: 'Acompte',
            status: 'VALID',
            paid_at: new Date().toISOString(),
            recorded_by_name: 'Caissier Démo',
            cancelled_at: null,
            cancelled_by_name: null,
            cancellation_reason: null,
          },
          { status: 201 },
        )
      }),
    )

    await user.clear(amountInput)
    await user.type(amountInput, '25000')
    expect(submitBtn).toBeEnabled()
    await Promise.all([user.click(submitBtn), user.click(submitBtn)])

    await waitFor(() => {
      expect(postCount).toBe(1)
    })
    expect(seenIdempotencyKey).toBeTruthy()
    await within(modal).findByText('EDU-2026-000777')

    // Revenu sur les vrais handlers MSW : teste l'enregistrement réel partiel + reçu imprimable + solde
    server.resetHandlers()
    await user.click(within(modal).getByRole('button', { name: 'Fermer' }))

    await user.click(screen.getByRole('button', { name: 'Enregistrer un paiement' }))
    const modal2 = await screen.findByRole('dialog', {
      name: `Enregistrer un paiement — ${thirdStudent.first_name} ${thirdStudent.last_name}`,
    })
    await user.type(within(modal2).getByLabelText('Montant à encaisser (FCFA)'), '25000')
    await user.click(within(modal2).getByRole('button', { name: 'Confirmer l’encaissement' }))

    await within(modal2).findByText(/EDU-\d{4}-\d{6}/)
    expect(mockDb.payments.length).toBe(originalLength + 1)
    const createdRecord = mockDb.payments[mockDb.payments.length - 1]!

    // Ouvre la vue de reçu prête à imprimer
    await user.click(within(modal2).getByRole('button', { name: 'Voir / Imprimer le reçu' }))
    const receiptDialog = await screen.findByRole('dialog', {
      name: `Reçu de paiement ${createdRecord.receipt_number}`,
    })
    expect(within(receiptDialog).getByText(/Reçu de scolarité/i)).toBeInTheDocument()
    expect(within(receiptDialog).getByRole('button', { name: 'Imprimer le reçu' })).toBeInTheDocument()
    await user.click(within(receiptDialog).getByRole('button', { name: 'Fermer' }))

    // Solde de la tranche via le bouton Encaisser sur la ligne + choix mode Mobile Money et note
    const encaisserButtons = await screen.findAllByRole('button', { name: 'Encaisser' })
    await user.click(encaisserButtons[0]!)
    const modal3 = await screen.findByRole('dialog', {
      name: `Enregistrer un paiement — ${thirdStudent.first_name} ${thirdStudent.last_name}`,
    })
    await user.selectOptions(within(modal3).getByLabelText('Mode de paiement'), 'MOBILE_MONEY')
    await user.type(within(modal3).getByLabelText('Note (facultative)'), 'Règlement complet')
    await user.click(within(modal3).getByRole('button', { name: /Solder la tranche/i }))
    await user.click(within(modal3).getByRole('button', { name: 'Confirmer l’encaissement' }))
    await within(modal3).findByText('Paiement enregistré')
    expect(mockDb.payments.length).toBe(originalLength + 2)
    await user.click(within(modal3).getByRole('button', { name: 'Fermer' }))

    // Vérifie le bouton Voir reçu depuis l'historique élève
    const seeReceiptBtns = await screen.findAllByRole('button', { name: 'Voir reçu' })
    await user.click(seeReceiptBtns[0]!)
    const studentReceiptModal = await screen.findByRole('dialog', {
      name: /Reçu de paiement EDU-/i,
    })
    await user.click(within(studentReceiptModal).getByRole('button', { name: 'Fermer' }))

    // Vérifie le rejeu idempotent côté serveur (même clé + même corps = 200 sans doublon, corps différent = 409)
    const cashierAuth = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'caisse@ecole-demo-a.test', password: 'DemoPassword2026!' }),
    })
    const cashierAuthJson = (await cashierAuth.json()) as { access: string }
    const cp1Config = mockDb.feeConfigs.find((fc) => fc.classroom === cp1.id)!
    const nextInstId = cp1Config.installments[2]!.id
    const replayKey = 'idem-replay-test-f4-001'
    const replayBody = {
      student: thirdStudent.id,
      installment: nextInstId,
      amount: 10000,
      payment_method: 'CASH',
      note: 'Test idempotence',
    }
    const firstCall = await fetch('/api/payments/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cashierAuthJson.access}`,
        'Idempotency-Key': replayKey,
      },
      body: JSON.stringify(replayBody),
    })
    expect(firstCall.status).toBe(201)
    const firstReceipt = ((await firstCall.json()) as { receipt_number: string }).receipt_number
    const countAfterFirst = mockDb.payments.length

    const secondReplay = await fetch('/api/payments/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cashierAuthJson.access}`,
        'Idempotency-Key': replayKey,
      },
      body: JSON.stringify(replayBody),
    })
    expect(secondReplay.status).toBe(200)
    expect(((await secondReplay.json()) as { receipt_number: string }).receipt_number).toBe(
      firstReceipt,
    )
    expect(mockDb.payments.length).toBe(countAfterFirst)

    const mismatchReplay = await fetch('/api/payments/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cashierAuthJson.access}`,
        'Idempotency-Key': replayKey,
      },
      body: JSON.stringify({ ...replayBody, amount: 11000 }),
    })
    expect(mismatchReplay.status).toBe(409)
  })

  it('permet à l’administrateur d’annuler avec motif et vérifie les droits parent + isolation', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    renderApp(['/finance'])
    await screen.findByRole('heading', { name: 'Centre financier' })

    const cancelButtons = await screen.findAllByRole('button', { name: 'Annuler' })
    expect(cancelButtons.length).toBeGreaterThan(0)

    await user.click(cancelButtons[0]!)
    const cancelDialog = await screen.findByRole('dialog', { name: /Annuler le reçu EDU-/i })
    const confirmCancelBtn = within(cancelDialog).getByRole('button', {
      name: 'Confirmer l’annulation',
    })
    expect(confirmCancelBtn).toBeDisabled()

    await user.type(
      within(cancelDialog).getByLabelText(/Motif d’annulation/i),
      'Annulation test audit',
    )
    expect(confirmCancelBtn).toBeEnabled()
    await user.click(confirmCancelBtn)

    await screen.findByText('Annulation test audit')

    // Isolation / Parent : le parent voit son enfant mais pas un autre élève (404) ni le centre global (403)
    const tokenRes = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'parent@ecole-demo-a.test', password: 'DemoPassword2026!' }),
    })
    const loginJson = (await tokenRes.json()) as { access: string }
    const headers = { Authorization: `Bearer ${loginJson.access}` }

    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const cp1Enrollments = mockDb.enrollments.filter((e) => e.classroom === cp1.id)
    const ownChildId = cp1Enrollments[0]!.student
    const otherChildId = cp1Enrollments[4]!.student
    const schoolBStudentId = mockDb.students.find((s) => s.school === SCHOOL_B_ID)!.id

    const ownRes = await fetch(`/api/payments/students/${ownChildId}/status/`, { headers })
    expect(ownRes.status).toBe(200)

    const otherRes = await fetch(`/api/payments/students/${otherChildId}/status/`, { headers })
    expect(otherRes.status).toBe(404)

    const foreignRes = await fetch(`/api/payments/students/${schoolBStudentId}/status/`, { headers })
    expect(foreignRes.status).toBe(404)

    const summaryRes = await fetch('/api/payments/summary/', { headers })
    expect(summaryRes.status).toBe(403)

    // Un caissier ne peut pas annuler via API (403)
    const cashierLogin = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'caisse@ecole-demo-a.test', password: 'DemoPassword2026!' }),
    })
    const cashierJson = (await cashierLogin.json()) as { access: string }
    const validPayment = mockDb.payments.find((p) => p.status === 'VALID')!
    const cancelByCashier = await fetch(`/api/payments/${validPayment.id}/cancel/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cashierJson.access}`,
      },
      body: JSON.stringify({ reason: 'Tentative caissier' }),
    })
    expect(cancelByCashier.status).toBe(403)
  })
})
