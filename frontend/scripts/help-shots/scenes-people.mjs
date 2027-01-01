/** Scènes de la caisse, de l'enseignant et du parent. */
export const CASHIER_SCENES = {
    async encaisser({ page, go, shot, button }) {
        await go('/finance?tab=pensions')
        const pupil = page.getByRole('main').getByRole('button', { name: /EDU-|CP|CE|CM/ })
        const late = pupil.filter({ hasText: 'En retard' })
        await shot('encaisser-eleve', late)
        await late.first().click()
        await shot('encaisser-bouton', button('Enregistrer un paiement'))
        await button('Enregistrer un paiement').click()
        await page.getByLabel('Montant à encaisser (FCFA)').fill('10000')
        await shot('encaisser-montant', page.getByLabel('Montant à encaisser (FCFA)'), { height: 460 })
        await page.getByRole('dialog').locator('button[type=submit]').click()
        await page.waitForTimeout(900)
        await shot('encaisser-recu', page.getByRole('dialog').getByRole('button', { name: /reçu/i }), { height: 420 })
    },
    async recu({ page, go, shot, button }) {
        await go('/finance')
        const receipt = page.getByRole('main').getByRole('button', { name: /reçu/i })
        await shot('recu-ligne', receipt)
        await receipt.first().click()
        await shot('recu-imprimer', button('Imprimer le reçu'), { height: 460 })
    },
    async impayes({ page, go, shot }) {
        await go('/finance?tab=reports')
        await shot('impayes-liste', page.getByText(/^Liste des impayés/), { height: 420 })
        await shot('impayes-retard', page.getByText('En retard uniquement'))
    },
}

export const TEACHER_SCENES = {
    async appel({ page, go, shot, button }) {
        await go('/my-lessons')
        await shot('pointer-bouton', page.getByText('Pointer mon arrivée', { exact: true }))
        const call = page.getByRole('link', { name: /Faire l’appel/ })
        await shot('appel-cours', call)
        await call.first().click()
        await page.waitForTimeout(900)
        await shot('cartes-bouton', page.getByText('Scanner les cartes', { exact: true }))
        await page.getByRole('button', { name: /^Absent/ }).first().click()
        await shot('appel-marquer', page.getByRole('button', { name: /^Absent/ }))
        await shot('appel-terminer', button('Terminer l’appel'))
    },
    async saisie({ page, go, shot, button }) {
        await go('/grades')
        const open = page.getByRole('link', { name: /Saisir les notes/ })
        await shot('saisie-matiere', open)
        await open.first().click()
        await page.waitForTimeout(900)
        await shot('saisie-grille', page.getByLabel(/^Note de /))
        await shot('saisie-enregistrer', button('Enregistrer'))
        await shot('horsligne-preparer', button('Préparer hors connexion'))
        await button('Préparer hors connexion').click()
        await shot('horsligne-garder', button('Garder cette grille'))
    },
    async envoi({ page, go, shot }) {
        await go('/grades')
        const send = page.getByRole('button', { name: /Soumettre pour validation/ })
        await shot('envoi-classe', page.getByRole('tab', { name: 'Saisie par matière' }), { height: 460 })
        await shot('envoi-soumettre', send)
    },
    async mot({ page, go, shot, button }) {
        await go('/notices')
        await shot('mot-liste', button('Écrire un mot'))
        await button('Écrire un mot').click()
        await page.getByLabel(/^Message/).fill('Demain, chaque élève apporte son cahier de dessin.')
        await shot('mot-ecrire', button('Envoyer à la direction'), { height: 460 })
    },
    async salaire({ page, go, shot }) {
        await go('/my-salaries')
        await shot('salaire-liste', page.getByRole('heading', { name: 'Mes salaires' }), { height: 460, mark: false })
    },
}

export const PARENT_SCENES = {
    async accueil({ page, go, shot }) {
        await go('/parent')
        await shot('parent-resultats', page.getByRole('link', { name: 'Résultats' }), { height: 300 })
        await shot('parent-emploi-lien', page.getByText('Voir l’emploi du temps'))
        await shot('parent-absences-lien', page.getByText('Voir les absences'))
        await shot('parent-pension', page.getByText(/Il reste/))
        await shot('parent-recus', page.getByText('Voir les reçus de paiement'))
        await page.getByText('Voir les reçus de paiement').first().click()
        await shot('parent-recu', page.getByRole('button', { name: /^Télécharger le reçu/ }), { height: 460 })
    },
    async notes({ page, go, shot }) {
        await go('/parent/results')
        await shot('parent-notes', page.getByLabel('Séquence des résultats'), { height: 520 })
    },
    async emploi({ page, go, shot }) {
        await go('/parent/timetable')
        await shot('parent-emploi', page.getByRole('button', { name: 'Semaine suivante' }), { height: 460 })
    },
    async motif({ page, go, shot, button }) {
        await go('/parent/attendance')
        await shot('parent-motif-lien', button(/^Donner un motif/, false))
        await button(/^Donner un motif/, false).first().click()
        await page.locator('form').getByRole('textbox').first().fill('Il était malade, il a vu un médecin.')
        await shot('parent-motif', button('Envoyer'), { height: 480 })
    },
    async ecole({ page, go, shot, button }) {
        await go('/parent/support')
        await shot('parent-assistance', page.getByRole('link', { name: 'Assistance' }), { height: 300 })
        await page.getByLabel('École et enfant concernés').selectOption({ index: 1 })
        await page.getByLabel(/^Objet/).fill('Rendez-vous')
        await page.getByLabel(/^Votre message/).fill('Bonjour, je souhaite rencontrer l’enseignant de mon fils.')
        await shot('parent-demande', button('Envoyer la demande'), { height: 460 })
    },
    async profil({ page, go, shot, button }) {
        await go('/parent/profile')
        await shot('parent-alertes', button('Activer les alertes'))
        await shot('parent-installer', button('Installer l’application'), { height: 300 })
        await shot('parent-motdepasse-lien', button('Changer le mot de passe'), { height: 300 })
        await button('Changer le mot de passe').click()
        await shot('parent-motdepasse', page.getByLabel('Mot de passe actuel'), { height: 420 })
    },
}
