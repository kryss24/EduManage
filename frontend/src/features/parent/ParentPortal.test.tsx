import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { SCHOOL_B_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

describe('Espace parent mobile-first (360 px), bulletins publiés et cloisonnement', () => {
  it('fonctionne à 360 px, affiche l’école après login, change d’enfant, lit résultats/notifications/assistance/profil et respecte axe', async () => {
    const user = userEvent.setup()
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 360,
    })

    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:parent-pdf')
    const revokeObjectURLSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})

    try {
      // Avant connexion (p.44) : la page de connexion n'affiche pas le nom d'école
      const loginView = renderApp(['/login'])
      await screen.findByRole('heading', { name: 'Connexion' })
      expect(screen.queryByText('[DEMO] École Les Palmiers')).not.toBeInTheDocument()
      loginView.unmount()

      seedMockSessionCookie('parent@ecole-demo-a.test')
      const { container } = renderApp(['/parent'])

      // Après connexion : en-tête avec nom d'école + pastille notifications non lues + bandeau
      await screen.findByRole('heading', { name: 'Accueil parent' })
      expect(screen.getByText('[DEMO] École Les Palmiers')).toBeInTheDocument()
      await screen.findByRole('link', { name: /Notifications \(2 non lues\)/i })
      expect(await axe(container)).toHaveNoViolations()

      // Sélection d'enfant + séquence publiée (Séq. 1) vs non publiée (Séq. 3)
      const childButtons = within(
        screen.getByRole('group', { name: /Sélecteur d’enfant/i }),
      ).getAllByRole('button')
      expect(childButtons.length).toBeGreaterThanOrEqual(2)
      await user.click(childButtons[1]!)
      expect(childButtons[1]).toHaveAttribute('aria-pressed', 'true')
      await screen.findByText('Patrick Fotso')

      const seq3 = mockDb.sequences.find((s) => s.school === '11111111-1111-4111-8111-111111111101' && s.number === 3)!
      const seq1 = mockDb.sequences.find((s) => s.school === '11111111-1111-4111-8111-111111111101' && s.number === 1)!
      await user.selectOptions(screen.getByLabelText('Séquence'), seq3.id)
      await screen.findByText(/ne sont pas encore publiées/i)
      await user.selectOptions(screen.getByLabelText('Séquence'), seq1.id)
      await screen.findByText('Moyenne générale')

      // Carte pension + reçus PDF
      await user.click(screen.getByRole('button', { name: 'Voir les reçus de paiement' }))
      const pdfReceiptBtns = await screen.findAllByRole('button', {
        name: 'Télécharger le reçu (PDF)',
      })
      await user.click(pdfReceiptBtns[0]!)
      await waitFor(() => {
        expect(createObjectURLSpy).toHaveBeenCalled()
        expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:parent-pdf')
      })

      // Navigation au clavier entre onglets du bas (Résultats)
      const resultsTab = screen.getByRole('link', { name: 'Résultats' })
      resultsTab.focus()
      expect(document.activeElement).toBe(resultsTab)
      await user.keyboard('{Enter}')

      await screen.findByRole('heading', { name: 'Résultats scolaires' })
      const resultsSeqSelect = await screen.findByLabelText('Séquence des résultats')
      await user.selectOptions(resultsSeqSelect, seq3.id)
      await screen.findByText('Résultats non publiés')
      await user.selectOptions(await screen.findByLabelText('Séquence des résultats'), seq1.id)
      const downloadBulletinBtn = await screen.findByRole('button', {
        name: 'Télécharger le bulletin (PDF)',
      })
      await user.click(downloadBulletinBtn)
      await waitFor(() => {
        expect(revokeObjectURLSpy).toHaveBeenCalledTimes(2)
      })
      expect(await axe(container)).toHaveNoViolations()

      // Onglet Assistance : envoi d'une demande
      await user.click(screen.getByRole('link', { name: 'Assistance' }))
      await screen.findByRole('heading', { name: 'Assistance' })
      await user.type(screen.getByLabelText('Sujet / Matière'), 'Justificatif absence')
      await user.type(
        screen.getByLabelText('Description'),
        'Mon enfant était absent pour consultation médicale.',
      )
      await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
      await screen.findByText(/demande d’assistance a bien été transmise/i)
      await screen.findByText('Justificatif absence')

      // Onglet Notifications : non lues en gras, marquer comme lu -> mise à jour de la pastille
      await user.click(screen.getByRole('link', { name: /Notifications/i }))
      await screen.findByRole('heading', { name: 'Notifications' })
      const markReadBtns = await screen.findAllByRole('button', { name: 'Marquer comme lu' })
      await user.click(markReadBtns[0]!)
      await screen.findByRole('link', { name: /Notifications \(1 non lue\)/i })
      await user.click(screen.getByRole('button', { name: 'Tout marquer comme lu' }))
      await screen.findByText('Toutes les notifications sont lues')

      // Onglet Profil : modification du nom et du téléphone via modale
      await user.click(screen.getByRole('link', { name: 'Profil' }))
      await screen.findByRole('heading', { name: 'Profil parent' })
      const editProfileBtn = await screen.findByRole('button', {
        name: /Modifier le nom \/ mot de passe/i,
      })
      await user.click(editProfileBtn)
      const profileModal = await screen.findByRole('dialog', {
        name: /Modifier le profil et le mot de passe/i,
      })
      const phoneInput = within(profileModal).getByLabelText('Téléphone')
      await user.clear(phoneInput)
      await user.type(phoneInput, '+237 677889900')
      await user.type(within(profileModal).getByLabelText('Mot de passe actuel'), 'DemoPassword2026!')
      await user.type(within(profileModal).getByLabelText('Nouveau mot de passe'), 'V!cto1reSoleil2026#')
      await user.type(
        within(profileModal).getByLabelText('Confirmer le nouveau mot de passe'),
        'V!cto1reSoleil2026#',
      )
      await user.click(within(profileModal).getByRole('button', { name: 'Enregistrer' }))
      await screen.findByText(/profil et votre mot de passe ont été mis à jour/i)
      await screen.findByText('+237 677889900')
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      })
      createObjectURLSpy.mockRestore()
      revokeObjectURLSpy.mockRestore()
    }
  })

  it('cloisonne strictement le parent sur ses propres enfants et bloque les autres rôles', async () => {
    const parentAuth = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'parent@ecole-demo-a.test', password: 'DemoPassword2026!' }),
    })
    const parentJson = (await parentAuth.json()) as { access: string }
    const pHeaders = { Authorization: `Bearer ${parentJson.access}` }

    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const cp1Enrollments = mockDb.enrollments.filter((e) => e.classroom === cp1.id)
    const nonChildStudentId = cp1Enrollments[5]!.student
    const schoolBStudentId = mockDb.students.find((s) => s.school === SCHOOL_B_ID)!.id
    const seq1 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 1)!

    // Autre élève de la même école -> 404
    expect((await fetch(`/api/parent/children/${nonChildStudentId}/overview/`, { headers: pHeaders })).status).toBe(404)
    expect((await fetch(`/api/parent/children/${nonChildStudentId}/results/`, { headers: pHeaders })).status).toBe(404)
    expect((await fetch(`/api/students/${nonChildStudentId}/report-card.pdf?sequence=${seq1.id}`, { headers: pHeaders })).status).toBe(404)

    // Élève d'une autre école -> 404
    expect((await fetch(`/api/parent/children/${schoolBStudentId}/overview/`, { headers: pHeaders })).status).toBe(404)

    // Un enseignant ne peut pas accéder à /api/parent/children/ -> 403
    const teacherAuth = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'enseignant.cp1.fr@ecole-demo-a.test',
        password: 'DemoPassword2026!',
      }),
    })
    const teacherJson = (await teacherAuth.json()) as { access: string }
    expect(
      (
        await fetch('/api/parent/children/', {
          headers: { Authorization: `Bearer ${teacherJson.access}` },
        })
      ).status,
    ).toBe(403)
  })
})
