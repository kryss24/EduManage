# Recette du frontend

> **À compléter** : le cahier des charges n'est pas dans le dépôt (`docs/README.md` le signale déjà). Les libellés AUTH-01 à SEC-02 sont donc inconnus ici. Le tableau suit les fonctions livrées ; la colonne « Critère » reste à remplir une fois le document ajouté dans `docs/`, et tout critère sans ligne sera à traiter comme non couvert.

**Portée** : tous les tests utilisent l'API simulée. « Couvert » vaut pour le frontend seul ; chaque ligne est à rejouer avec le backend réel (prompt T).

Fichiers relatifs à `frontend/src/`, sauf `e2e/` (dans `frontend/`).

| Critère | Domaine | Ce qui est vérifié | Test ou procédure | Statut |
|---|---|---|---|---|
| | Authentification | Connexion et accueil propre à chaque rôle | `e2e/parcours.e2e.ts`, `auth/AuthProvider.test.tsx` | Couvert, sauf super-administrateur en bout en bout |
| | Authentification | Message générique, blocage après 5 échecs | `auth/AuthProvider.test.tsx` | Couvert |
| | Authentification | Session restaurée, expirée, coupée | `auth/SessionRecovery.test.tsx`, `api/client.test.ts` | Couvert |
| | Authentification | Mot de passe oublié, réponse identique que le compte existe ou non | `features/schools/SchoolsAndUsers.test.tsx` | Partiel : envoi réel de l'e-mail non vérifiable ici |
| | Écoles et comptes | Création, activation, invitation, désactivation | `features/schools/SchoolsAndUsers.test.tsx` | Couvert |
| | Paramètres | Réglages de l'école et effet de chacun | `features/settings/SchoolRules.test.tsx` | Couvert ; contrat backend à implémenter |
| | Identité de l'école | Envoi, retrait, fichier refusé, logo hors offre | `features/settings/IdentityPanel.test.tsx` | Couvert |
| | Mots aux parents | Proposition par l'enseignant, validation par la direction, lecture par le parent | `features/notices/Notices.test.tsx` | Couvert ; contrat backend à implémenter |
| | Année scolaire | Années, séquences, niveaux, classes | `features/settings/SettingsPage.test.tsx`, `features/academics/ClassroomsPage.test.tsx` | Couvert |
| | Élèves | Création, filtres, tuteurs, photo | `features/students/StudentsPage.test.tsx` | Couvert |
| | Enseignants, matières | Affectations, coefficients, salaire masqué | `features/teachers/TeachersAndSubjects.test.tsx` | Couvert |
| | Mes salaires | Mois par mois, annulation et motif, reçu, accès enseignant seul | `features/salaries/MySalaries.test.tsx` | Couvert |
| | Enseignant, plusieurs écoles | Choix de l'école, changement depuis le menu, accord ou refus, accès retiré, notes hors connexion envoyées à leur école | `features/teacherSchools/TeacherSchools.test.tsx` | Couvert ; backend prêt, pas encore relié |
| | Parent qui enseigne | Choix de l'espace, changement depuis le menu, accord ou refus, accès retiré d'un seul côté, notes gardées sur l'appareil | `features/spaces/Spaces.test.tsx` | Couvert ; backend prêt, pas encore relié |
| | Plusieurs rôles | Choix du poste, changement depuis le menu, droits du poste ouvert seulement, accord ou refus, poste retiré, caisse et son propre enfant, direction et ses propres notes | `features/spaces/Posts.test.tsx` | Couvert ; backend prêt, pas encore relié |
| | Accès par rôle | Couper et rouvrir un seul rôle, confirmation, direction protégée, autres écoles intactes | `features/settings/UserAccess.test.tsx` | Couvert ; backend prêt, pas encore relié |
| | Notes | Saisie, bornes, pas de 0,25, import Excel | `features/grades/GradesAndEntry.test.tsx`, `e2e/parcours.e2e.ts` | Couvert |
| | Notes | Soumission, renvoi, validation, publication | `features/grades/GradeWorkflow.test.tsx` | Couvert |
| | Notes hors connexion | Préparation, saisie, réouverture, envoi | `e2e/hors-ligne.e2e.ts`, `features/offline/` | Couvert |
| | Notes hors connexion | Conflit réglé sans perte | `e2e/hors-ligne.e2e.ts`, `features/offline/sync.test.ts` | Couvert ; contrat backend à implémenter |
| | Pension | Tranches, échéances, droits du caissier | `features/fees/FeesPage.test.tsx` | Couvert |
| | Paiements | Encaissement sans doublon, plafond, annulation | `features/payments/PaymentsPage.test.tsx`, `e2e/parcours.e2e.ts` | Couvert |
| | Documents | Reçus et bulletins PDF, export groupé | `features/documents/DocumentsAndReports.test.tsx` | Partiel : contenu des PDF produit par le backend |
| | Modèles de l'école | Import, zones à la souris et au clavier, caches, brouillon, exemple, mise en service, suppression | `features/templates/Templates.test.tsx`, `features/templates/zones.test.ts` | Partiel : PDF produit par le backend ; en démo, un PDF importé est remplacé par une page neutre |
| | Cartes d'élève | Classe, sélection, carte seule, élèves sans photo, accès direction seule | `features/studentCards/StudentCards.test.tsx` | Partiel : impression sur une vraie imprimante à faire |
| | Emploi du temps | Semaine habituelle, refus des doublons, changement à une date, horaires et salles, vues enseignant et parent | `features/timetable/Timetable.test.tsx` | Partiel : impression sur une vraie imprimante à faire |
| | Présences | Appel par l'enseignant ou la direction, retard sous le délai compté présent, correction avec motif, justification, motifs des parents acceptés ou refusés, vue du parent, Starter sans motif, réglages | `features/attendance/Attendance.test.tsx` | Partiel : la photo jointe est redessinée par le backend |
| | Pointage | Scan depuis « Mes cours », retard, autre salle, QR refusé, trop tôt, arrivée notée par la direction avec motif, téléphone délié, contrat à l'heure, réglages, QR renouvelé et affiche | `features/checkins/CheckIns.test.tsx`, `e2e/parcours.e2e.ts` | Partiel : à essayer avec de vrais téléphones (Android et iPhone) et une affiche imprimée |
| | Cartes à scanner, sans réseau | Scan continu, carte inconnue, déjà scannée, retard, élève sans carte, appel et arrivée gardés puis envoyés une seule fois, refus affiché, effacement à la déconnexion, carte perdue, QR dans un modèle | `features/badges/Badges.test.tsx`, `features/offline/week.test.ts`, `e2e/presences.e2e.ts` | Partiel : à essayer avec de vrais téléphones (Android et iPhone) et des cartes imprimées |
| | Contrôles et alertes | Constats filtrés, traités avec commentaire et remis à traiter, offre insuffisante, réglages, message d'absence qui ouvre le motif, une seule alerte puis correction, alertes activées, essayées, discrètes, refusées et arrêtées à la déconnexion | `features/checks/Checks.test.tsx`, `features/parent/ParentAlerts.test.tsx`, `e2e/alertes.e2e.ts` | Partiel : l'envoi à un vrai téléphone (Android et iPhone) est à essayer sur le serveur |
| | Tableaux d'honneur | Liste, aperçu, retrait et remise, impression, réglages, encadré du parent sans téléchargement | `features/honorRolls/HonorRolls.test.tsx` | Partiel : impression sur une vraie imprimante à faire |
| | Rapports, salaires | Rapports, export CSV, salaires | `features/documents/DocumentsAndReports.test.tsx` | Couvert |
| | Bilan | Période, totaux par mois, exports | `features/reports/BalancePanel.test.tsx` | Couvert |
| | Tableaux de bord | Synthèse par rôle | `features/dashboard/Dashboards.test.tsx` | Couvert |
| | Espace parent | Ses enfants seulement, bulletin consultable sans téléchargement, 360 px | `features/parent/ParentPortal.test.tsx`, `e2e/parcours.e2e.ts` | Couvert ; le backend doit aussi refuser le téléchargement |
| | Installation | Manifeste, icônes, critères de Chromium | `e2e/hors-ligne.e2e.ts` | Partiel : installation sur un vrai téléphone à faire |
| | Paie | Heures validées, rejetées ou corrigées, montant d'un vacataire, retenue d'un permanent, « Mes heures » | `features/payroll/Payroll.test.tsx`, `e2e/paie.e2e.ts` | Couvert |
| | Nouvelle année | Six étapes, reprise et abandon, hausse de pension, poste à pourvoir, classe trop petite, admission avec motif, passage en plusieurs fois, année passée et impayé chez le parent | `features/newYear/NewYear.test.tsx`, `e2e/nouvelle-annee.e2e.ts` | Couvert ; backend prêt, pas encore relié |
| | Invitations | Enseignant et parent invités à la création ou plus tard, adresse ajoutée ou déjà prise, compte existant non révélé, offre sans espace parent, question unique après un import, envoi ralenti par le serveur | `features/invitations/Invitations.test.tsx` | Partiel : la réception du vrai e-mail est à essayer sur le serveur |
| | Aide | Guides du rôle ouvert seulement, recherche, guide suivant, impression de tout le guide, images présentes et refaites par le script, petit téléphone | `features/help/Help.test.tsx`, `scripts/help-shots.test.mjs`, `e2e/aide.e2e.ts` | Partiel : impression sur une vraie imprimante à faire |
| | Accessibilité | axe, contrastes compris | `test/accessibility.test.tsx`, `e2e/qualite.e2e.ts` | Partiel : aucun essai avec un lecteur d'écran |
| | Performance | Affichage sur réseau lent, poids des pages | `e2e/qualite.e2e.ts`, `npm run verify:prod` | Couvert |
| | Sécurité | Cloisonnement par école et par rôle | `features/dashboard/Dashboards.test.tsx`, `features/payments/PaymentsPage.test.tsx` | Partiel : la protection réelle est côté backend |
| | Sécurité | Ni jeton ni donnée d'élève dans les caches, effacement à la déconnexion et après 24 h | `e2e/hors-ligne.e2e.ts`, `features/offline/sync.test.ts` | Couvert |
| | Sécurité | Production sans API simulée | `npm run verify:prod`, `config/env.test.ts` | Couvert |

## Essais manuels à faire

1. **Téléphone Android** : ouvrir le site dans Chrome, menu « Installer l'application », lancer depuis l'icône.
2. **iPhone** : Safari, Partager, « Sur l'écran d'accueil ».
3. **Mode avion** : préparer une grille, passer en mode avion, fermer puis rouvrir l'application, saisir, enregistrer, rétablir le réseau. En démo, le mot de passe est redemandé.
4. **Mise à jour** : garder l'application ouverte pendant un déploiement ; « Nouvelle version disponible » doit apparaître à la réouverture.
