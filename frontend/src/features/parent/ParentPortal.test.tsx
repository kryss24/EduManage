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
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    try {
      // Avant connexion (p.44) : la page de connexion n'affiche pas le nom d'école
      const loginView = renderApp(['/login'])
      await screen.findByRole('heading', { name: 'Connexion' })
      expect(screen.queryByText('[DEMO] École Les Palmiers')).not.toBeInTheDocument()
      loginView.unmount()

      seedMockSessionCookie('parent@ecole-demo-a.test')
      const { container } = renderApp(['/parent'])

      // Après connexion : en-tête avec nom d'école + pastille notifications non lues + bandeau
      await screen.findByRole('heading', { name: 'Grace Kamga' })
      expect(screen.getAllByText('[DEMO] École Les Palmiers')[0]).toBeInTheDocument()
      await screen.findByRole('link', {
        name: /Notifications \(3 non lues\)/i,
      })
      expect(await axe(container)).toHaveNoViolations()

      // Sélection d'enfant + séquence publiée (Séq. 1) vs non publiée (Séq. 6)
      const childButtons = within(
        screen.getByRole('group', { name: /Sélecteur d’enfant/i }),
      ).getAllByRole('button')
      expect(childButtons.length).toBeGreaterThanOrEqual(2)
      await user.click(childButtons[1]!)
      expect(childButtons[1]).toHaveAttribute('aria-pressed', 'true')
      await screen.findByRole('heading', { name: 'Patrick Fotso' })

      const seq6 = mockDb.sequences.find(
        (s) => s.school === '11111111-1111-4111-8111-111111111101' && s.number === 6,
      )!
      const seq1 = mockDb.sequences.find(
        (s) => s.school === '11111111-1111-4111-8111-111111111101' && s.number === 1,
      )!
      // L'accueil ne répète pas les résultats : il y renvoie
      await screen.findByText(/Les notes de la Séquence \d sont publiées/i)
      expect(screen.queryByText('Moyenne générale')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Séquence des résultats')).not.toBeInTheDocument()

      // Carte pension + reçus PDF
      await user.click(screen.getByRole('button', { name: 'Voir les reçus de paiement' }))
      const pdfReceiptBtns = await screen.findAllByRole('button', {
        name: /Télécharger le reçu .* \(PDF\)/,
      })
      await user.click(pdfReceiptBtns[0]!)
      await waitFor(() => {
        expect(createObjectURLSpy).toHaveBeenCalled()
        expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:parent-pdf')
      })

      // Le reçu s'ouvre aussi à l'écran
      await user.click(screen.getAllByRole('button', { name: /^Voir le reçu EDU-/ })[0]!)
      const receipt = await screen.findByRole('dialog', {
        name: /Reçu de paiement EDU-/i,
      })
      await user.click(await within(receipt).findByRole('button', { name: 'Fermer' }))

      // Navigation au clavier entre onglets du bas (Résultats)
      const resultsTab = screen.getByRole('link', { name: 'Résultats' })
      resultsTab.focus()
      expect(document.activeElement).toBe(resultsTab)
      await user.keyboard('{Enter}')

      await screen.findByRole('heading', { name: 'Relevé de notes' })
      // L'enfant choisi à l'accueil reste sélectionné
      expect(screen.getByRole('button', { name: /^Patrick/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      const resultsSeqSelect = await screen.findByLabelText('Séquence des résultats')
      await user.selectOptions(resultsSeqSelect, seq6.id)
      await screen.findByText('Résultats non publiés')
      await user.selectOptions(await screen.findByLabelText('Séquence des résultats'), seq1.id)
      await screen.findByText('Moyenne générale')
      // La courbe couvre les cinq séquences publiées
      expect(
        await screen.findByRole('img', {
          name: /^Moyennes : Séq\. 1 .*Séq\. 5 /,
        }),
      ).toBeInTheDocument()
      // Règle : un parent consulte ses résultats mais ne télécharge pas le bulletin
      expect(screen.queryByRole('button', { name: /bulletin/i })).not.toBeInTheDocument()
      expect(await axe(container)).toHaveNoViolations()

      // Onglet Assistance : envoi d'une demande
      await user.click(screen.getByRole('link', { name: 'Assistance' }))
      await screen.findByRole('heading', { name: 'Écrire à l’école' })
      await user.type(screen.getByLabelText('Objet'), 'Justificatif absence')
      await user.type(
        screen.getByLabelText('Votre message'),
        'Mon enfant était absent pour consultation médicale.',
      )
      await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
      await screen.findByText(/demande d’assistance a bien été transmise/i)
      await screen.findByText('Justificatif absence')

      // Onglet Notifications : non lues en gras, marquer comme lu -> mise à jour de la pastille
      await user.click(screen.getByRole('link', { name: /Notifications/i }))
      await screen.findByRole('heading', { name: 'Notifications' })
      const markReadBtns = await screen.findAllByRole('button', {
        name: 'Marquer comme lu',
      })
      await user.click(markReadBtns[0]!)
      await screen.findByRole('link', {
        name: /Notifications \(2 non lues\)/i,
      })
      await user.click(screen.getByRole('button', { name: 'Tout marquer comme lu' }))
      await screen.findByText('Toutes les notifications sont lues')

      // Onglet Profil : modification du nom et du téléphone via modale
      await user.click(screen.getByRole('link', { name: 'Profil' }))
      await screen.findByRole('heading', { name: 'Mon profil' })
      await user.click(
        await screen.findByRole('button', {
          name: 'Modifier mes informations',
        }),
      )
      const identityModal = await screen.findByRole('dialog', {
        name: 'Modifier mes informations',
      })
      const phoneInput = within(identityModal).getByLabelText('Téléphone')
      await user.clear(phoneInput)
      await user.type(phoneInput, '+237 677889900')
      await user.click(within(identityModal).getByRole('button', { name: 'Enregistrer' }))
      await screen.findByText('+237 677889900')
      expect(await axe(container)).toHaveNoViolations()

      // Mot de passe : l'API ferme les sessions, donc retour à la connexion
      await user.click(screen.getByRole('button', { name: 'Changer le mot de passe' }))
      const passwordModal = await screen.findByRole('dialog', {
        name: 'Changer le mot de passe',
      })
      await user.type(
        within(passwordModal).getByLabelText('Mot de passe actuel'),
        'DemoPassword2026!',
      )
      await user.type(
        within(passwordModal).getByLabelText('Nouveau mot de passe'),
        'V!cto1reSoleil2026#',
      )
      await user.type(
        within(passwordModal).getByLabelText('Confirmer le nouveau mot de passe'),
        'V!cto1reSoleil2026#',
      )
      await user.click(
        within(passwordModal).getByRole('button', {
          name: 'Changer le mot de passe',
        }),
      )
      await screen.findByRole('heading', { name: 'Connexion' })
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
      body: JSON.stringify({
        email: 'parent@ecole-demo-a.test',
        password: 'DemoPassword2026!',
      }),
    })
    const parentJson = (await parentAuth.json()) as { access: string }
    const pHeaders = { Authorization: `Bearer ${parentJson.access}` }

    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
    const cp1Enrollments = mockDb.enrollments.filter((e) => e.classroom === cp1.id)
    const nonChildStudentId = cp1Enrollments[5]!.student
    const schoolBStudentId = mockDb.students.filter((s) => s.school === SCHOOL_B_ID)[1]!.id
    const seq1 = mockDb.sequences.find((s) => s.school === cp1.school && s.number === 1)!

    // Autre élève de la même école -> 404
    expect(
      (
        await fetch(`/api/parent/children/${nonChildStudentId}/overview/`, {
          headers: pHeaders,
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await fetch(`/api/parent/children/${nonChildStudentId}/results/`, {
          headers: pHeaders,
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await fetch(`/api/students/${nonChildStudentId}/report-card.pdf?sequence=${seq1.id}`, {
          headers: pHeaders,
        })
      ).status,
    ).toBe(403)

    // Bulletin PDF interdit au parent, même pour son propre enfant
    const ownChildId = cp1Enrollments[0]!.student
    expect(
      (
        await fetch(`/api/parent/children/${ownChildId}/results/`, {
          headers: pHeaders,
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await fetch(`/api/students/${ownChildId}/report-card.pdf?sequence=${seq1.id}`, {
          headers: pHeaders,
        })
      ).status,
    ).toBe(403)

    // Élève d'une autre famille, dans l'autre école du parent -> 404
    expect(
      (
        await fetch(`/api/parent/children/${schoolBStudentId}/overview/`, {
          headers: pHeaders,
        })
      ).status,
    ).toBe(404)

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
