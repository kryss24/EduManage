import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

describe('Workflow de validation des notes et classements (p.17 et p.36)', () => {
  it('exécute le workflow complet (refus incomplet, soumission, renvoi avec commentaire, validation, publication irréversible)', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')

    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const seq2 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 2)!

    // L'enseignant ne voit pas l'onglet d'administration Validation & Publication
    const teacherView = renderApp(['/grades'])
    await screen.findByRole('heading', { name: 'Gestion des notes' })
    expect(
      screen.queryByRole('button', { name: 'Validation & Publication' }),
    ).not.toBeInTheDocument()

    // Séquence 3 (incomplète sur CP1) : soumission refusée 409 avec liste des manques
    const submitButtonsSeq3 = await screen.findAllByRole('button', {
      name: 'Soumettre pour validation',
    })
    await user.click(submitButtonsSeq3[0]!)
    await screen.findByText(/Toutes les notes de la classe doivent être saisies/i)
    expect(screen.getAllByText(/note\(s\) manquante\(s\) sur 15/i).length).toBeGreaterThan(0)

    // Séquence 2 sur CP1 (complète) : soumission réussie -> passe à Soumise
    await user.selectOptions(screen.getByLabelText(/Séquence/i), seq2.id)
    await user.selectOptions(screen.getByLabelText('Classe'), cp1.id)
    const submitBtnSeq2 = await screen.findByRole('button', {
      name: 'Soumettre pour validation',
    })
    await user.click(submitBtnSeq2)

    await screen.findByText(/soumises pour validation/i)
    await screen.findByText('Soumise')
    teacherView.unmount()

    // L'administrateur examine, renvoie avec commentaire, puis valide et publie irréversiblement
    seedMockSessionCookie('admin@ecole-demo-a.test')
    const { container } = renderApp(['/grades'])
    await screen.findByRole('heading', { name: 'Gestion des notes' })
    await user.click(screen.getByRole('button', { name: 'Validation & Publication' }))

    const adminSeqSelect = screen.getByLabelText(/Séquence/i)
    await within(adminSeqSelect).findByRole('option', { name: /Séquence 2/i })
    await user.selectOptions(adminSeqSelect, seq2.id)
    await user.click(await screen.findByRole('button', { name: /CP1 — Séq\. 2/i }))
    await screen.findByRole('heading', { name: /Revue — CP1 \(Séquence 2\)/i })
    expect(screen.getByText('#1')).toBeInTheDocument()
    expect(screen.getByText('Soumission pour validation')).toBeInTheDocument()

    expect(await axe(container)).toHaveNoViolations()

    // Renvoi avec commentaire obligatoire
    await user.click(screen.getByRole('button', { name: 'Renvoyer avec commentaire' }))
    const returnDialog = await screen.findByRole('dialog', { name: /Renvoyer les notes — CP1/i })
    await user.type(
      within(returnDialog).getByLabelText(/Commentaire pour l’enseignant/i),
      'Vérifier les notes de Dictée',
    )
    await user.click(within(returnDialog).getByRole('button', { name: 'Confirmer le renvoi' }))

    await screen.findByText(/renvoyées à l'enseignant/i)
    await waitFor(() => {
      expect(screen.getAllByText(/Vérifier les notes de Dictée/i).length).toBeGreaterThan(0)
    })

    // Re-soumission enseignant -> admin valide -> admin publie (confirmation irréversible)
    const wfEntry = mockDb.gradeWorkflows.find(
      (w) => w.classroom === cp1.id && w.sequence === seq2.id,
    )!
    expect(wfEntry.status).toBe('OPEN')

    const adminLogin = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@ecole-demo-a.test', password: 'DemoPassword2026!' }),
    })
    const adminJson = (await adminLogin.json()) as { access: string }
    const teacherLogin = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'enseignant.cp1.fr@ecole-demo-a.test',
        password: 'DemoPassword2026!',
      }),
    })
    const teacherJson = (await teacherLogin.json()) as { access: string }

    // L'enseignant ne peut pas valider (403)
    await fetch('/api/grades/workflow/submit/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherJson.access}`,
      },
      body: JSON.stringify({ classroom: cp1.id, sequence: seq2.id }),
    })
    const validateByTeacher = await fetch('/api/grades/workflow/validate/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherJson.access}`,
      },
      body: JSON.stringify({ classroom: cp1.id, sequence: seq2.id }),
    })
    expect(validateByTeacher.status).toBe(403)

    // Rafraîchit la vue admin puis Valide et Publie
    await user.selectOptions(screen.getByLabelText('Classe'), cp1.id)
    const validateBtn = await screen.findByRole('button', { name: 'Valider' })
    await user.click(validateBtn)
    await screen.findByText(/ont été validées/i)

    await user.click(await screen.findByRole('button', { name: 'Publier les résultats' }))
    const publishDialog = await screen.findByRole('dialog', { name: /Publier les résultats — CP1/i })
    const publishConfirmBtn = within(publishDialog).getByRole('button', {
      name: 'Publier définitivement',
    })
    expect(publishConfirmBtn).toBeDisabled()

    await user.click(
      within(publishDialog).getByLabelText(/publication est définitive et irréversible/i),
    )
    expect(publishConfirmBtn).toBeEnabled()
    await user.click(publishConfirmBtn)

    await screen.findByText(/sont publiés définitivement/i)
    await screen.findByText(/la publication est irréversible et les notes sont verrouillées/i)

    // Tentative de renvoi après publication -> 409 publication_irreversible
    const returnAfterPublish = await fetch('/api/grades/workflow/return/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminJson.access}`,
      },
      body: JSON.stringify({
        classroom: cp1.id,
        sequence: seq2.id,
        comment: 'Tentative après publication',
      }),
    })
    expect(returnAfterPublish.status).toBe(409)
  })

  it('active rang, moyenne et appréciation dans /my-classes (p.36) et /classrooms/:id (p.17)', async () => {
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const seq1 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 1)!

    const user = userEvent.setup()
    const myClassesRender = renderApp(['/my-classes'])
    await screen.findByRole('heading', { name: /Liste et classement — CP1/i })
    await user.selectOptions(screen.getByLabelText('Séquence'), seq1.id)

    expect(await screen.findByRole('columnheader', { name: 'Rang' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Moyenne' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Appréciation' })).toBeInTheDocument()
    expect(screen.getByText('#1')).toBeInTheDocument()
    myClassesRender.unmount()

    renderApp([`/classrooms/${cp1.id}`])
    await screen.findByRole('heading', { name: 'Classement' })
    await user.selectOptions(screen.getByLabelText('Séquence de la classe'), seq1.id)
    expect(await screen.findByRole('columnheader', { name: 'Appréciation' })).toBeInTheDocument()
  })
})
