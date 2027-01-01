/** Scènes de la direction. Le nom d'une photo est celui cité par l'étape du guide. */
export const DIRECTION_SCENES = {
    async classes({ page, go, shot, button }) {
        await go('/classrooms')
        await shot('classes-liste', button('Ajouter une classe'))
        await button('Ajouter une classe').click()
        await shot('classes-fiche', page.getByLabel(/^Nom de la classe/), { height: 420 })
        await page.keyboard.press('Escape')
        await button('Importer (Excel)').click()
        await shot('classes-import', button(/modèle Excel/, false))
    },
    async eleves({ page, go, shot, button }) {
        await go('/students')
        await shot('eleves-liste', button('Ajouter un élève'))
        await button('Ajouter un élève').click()
        await shot('eleves-fiche', page.getByLabel(/^Prénom/), { height: 420 })
        await shot('eleves-tuteurs', button('+ Ajouter un tuteur'), { height: 420 })
        await page.getByLabel(/^E-mail/).fill('emmanuel.kamga@mail.cm')
        await shot('eleves-inviter', page.getByLabel('Envoyer une invitation'), { height: 420 })
        await page.keyboard.press('Escape')
        await button('Importer (Excel)').click()
        await shot('eleves-import', button(/modèle Excel/, false))
        await page.keyboard.press('Escape')
        await page.getByLabel('Rechercher un élève').fill('DEMO-A-0003')
        await page.getByText('1 résultat', { exact: true }).waitFor()
        await page.getByRole('link', { name: 'Voir' }).first().click()
        await shot('eleves-inviter-fiche', button(/^Inviter /, false))
    },
    async enseignants({ page, go, shot, button }) {
        await go('/teachers')
        await shot('enseignants-liste', button('Ajouter un enseignant'))
        await button('Ajouter un enseignant').click()
        await shot('enseignants-fiche', page.getByLabel(/^Adresse e-mail/), { height: 420 })
        await shot('enseignants-classes', page.getByRole('dialog').getByRole('checkbox').first().locator('xpath=ancestor::div[1]'))
        await page.getByLabel(/^Adresse e-mail/).fill('helene.nkomo@ecole.cm')
        await shot('enseignants-inviter', page.getByLabel('Envoyer une invitation'), { height: 420 })
    },
    async emploi({ page, go, shot, button }) {
        await go('/timetable')
        await shot('emploi-reglages', page.getByText('Régler les horaires et les salles'))
        await shot('emploi-classe', page.getByText('Par classe', { exact: true }))
        await button(/^Ajouter un cours/, false).first().click()
        await shot('emploi-case', button('Ajouter'), { height: 460 })
        await page.keyboard.press('Escape')
        await shot('emploi-semaine', page.getByText('Semaine précise', { exact: true }))
    },
    async absences({ page, go, shot }) {
        await go('/attendance')
        await shot('absences-jour', page.getByText('À justifier', { exact: true }))
        await page.getByRole('tab', { name: /^Motifs des parents/ }).click()
        await shot('absences-motifs', page.getByRole('tab', { name: /^Motifs des parents/ }), { height: 420 })
        await page.getByRole('tab', { name: /^Appels du jour/ }).click()
        await shot('absences-appels', page.getByRole('tab', { name: /^Appels du jour/ }), { height: 420 })
    },
    async mots({ page, go, shot, button }) {
        await go('/notices')
        await shot('mots-liste', button('Écrire un mot'))
        await button('Écrire un mot').click()
        await page.getByLabel(/^Message/).fill('La réunion des parents a lieu samedi à 9 h, dans la cour de l’école.')
        await shot('mots-ecrire', button('Publier'), { height: 500 })
        await page.keyboard.press('Escape')
        await shot('mots-valider', page.getByRole('tab', { name: /^À valider/ }), { height: 420 })
    },
    async demandes({ page, go, shot, button }) {
        await go('/support-requests')
        await shot('demandes-liste', button(/^À traiter/, false), { height: 420 })
        await page.getByLabel(/^Votre réponse/).fill('Bonjour, le reçu est prêt au secrétariat.')
        await shot('demandes-reponse', page.getByLabel(/^Votre réponse/))
        await page.getByLabel('Pour l’école, c’est réglé').check()
        await shot('demandes-regle', page.getByText('Pour l’école, c’est réglé'))
    },
    async notes({ page, go, shot, button }) {
        await go('/grades?tab=validation')
        await shot('notes-validation', page.getByRole('tab', { name: 'Validation & Publication' }), { height: 460 })
        const sequence = page.getByLabel(/^Séquence/).first()
        const fifth = await sequence.locator('option', { hasText: 'Séquence 5' }).getAttribute('value')
        await sequence.selectOption(fifth)
        await button(/^CE1 — Séq. 5/, false).click()
        await shot('notes-valider', button('Valider'))
        await button('Valider').click()
        await button('Publier les résultats').click()
        await page.getByRole('dialog').getByRole('checkbox').check()
        await shot('notes-publier', button('Publier définitivement'))
    },
    async bulletins({ page, go, shot, button }) {
        await go('/classrooms')
        await page.getByRole('main').getByRole('link', { name: 'Voir le détail' }).first().click()
        await page.waitForTimeout(900)
        const sequence = page.getByLabel('Séquence de la classe')
        await sequence.selectOption({ label: 'Séquence 5' })
        await page.waitForTimeout(600)
        await shot('bulletins-classement', page.getByLabel('Séquence de la classe'))
        await shot('bulletins-un', page.getByRole('button', { name: /Bulletin PDF/ }))
        await button('Exporter les bulletins (PDF)').click()
        await button('Télécharger l’archive').waitFor({ timeout: 20000 })
        await shot('bulletins-archive', button('Télécharger l’archive'))
    },
    async honneur({ page, go, shot, button }) {
        await go('/grades/honor-rolls')
        await shot('honneur-choix', page.getByLabel(/^Période/))
        await shot('honneur-retirer', button(/^Retirer/, false))
        await shot('honneur-imprimer', button(/^Imprimer les/, false))
    },
    async pension({ page, go, shot, button }) {
        await go('/finance?tab=config')
        await shot('pension-onglet', page.getByRole('tab', { name: 'Configuration des tranches' }), { height: 420 })
        await shot('pension-tranches', button('Répartir équitablement'), { height: 460 })
        await shot('pension-copier', button(/^Copier vers/, false))
    },
    async salaires({ page, go, shot, button }) {
        await go('/finance?tab=salaries')
        await shot('salaires-liste', page.getByRole('button', { name: /^Payer le salaire/ }))
        await page.getByRole('button', { name: /^Payer le salaire/ }).first().click()
        await shot('salaires-payer', button('Confirmer le paiement'), { height: 460 })
    },
    async annuler({ page, go, shot, button }) {
        await go('/finance')
        await shot('annuler-ligne', button('Annuler'))
        await button('Annuler').first().click()
        await page.getByLabel(/^Motif d’annulation/).fill('Montant mal saisi')
        await shot('annuler-motif', button('Confirmer l’annulation'), { height: 420 })
    },
    async annee({ page, go, shot, button, at }) {
        await at('2026-06-12T10:00:00')
        await go('/settings?tab=general')
        await shot('annee-bouton', button('Nouvelle année scolaire'))
        await button('Nouvelle année scolaire').click()
        await page.waitForTimeout(900)
        await button('Suivant').click()
        await page.waitForTimeout(700)
        await shot('annee-questions', page.getByRole('group', { name: /^Voulez-vous reproduire/ }), { height: 460, mark: false, top: true })
        await shot('annee-quitter', button('Enregistrer et quitter'))
        for (let step = 0; step < 4; step++) {
            await button('Suivant').click()
            await page.waitForTimeout(700)
        }
        await shot('annee-creer', button(/^Créer l/, false))
    },
}
