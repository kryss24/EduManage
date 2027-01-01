# Journal des écarts avec le périmètre de départ

Tout ce qui s'ajoute au périmètre de départ, ou le contredit, est noté ici : **quoi, pourquoi, où**.

- **À tenir à jour dans la même PR que le changement.** Une ligne par décision ; le détail reste dans le document cité.
- Différence de forme entre un contrat du frontend et l'API : dans `api-contracts/<module>-ecarts.md`, pas ici.
- **Référence** : le cahier des charges n'est pas dans le dépôt. Cette liste a été reconstituée le 26 décembre 2026 à partir des prompts de travail, des tickets et des décisions prises en cours de route. Elle est à relire avec le cahier des charges.

## Règles changées

| Départ | Maintenant | Pourquoi | Ticket, détail |
|---|---|---|---|
| Un compte appartient à une seule école | Un parent a **un seul compte pour toutes ses écoles**. Il accepte ou refuse chaque nouvelle école | Une famille peut avoir des enfants dans plusieurs écoles | SCRUM-38, [`api-parent.md`](api-parent.md#10-plusieurs-écoles) |
| Un enseignant a un compte par école | Il a **un seul compte**, accepte chaque nouvelle école et travaille dans **une école à la fois**. | Un enseignant peut être embauché dans plusieurs écoles | SCRUM-39, [`api-teachers-subjects.md`](api-teachers-subjects.md#7-plusieurs-écoles) |
| Un compte a un seul rôle | **Un compte par personne**, avec un ou plusieurs rôles : direction, caisse, enseignant, parent, dans une ou plusieurs écoles. Un seul s'ouvre à la fois, leurs droits ne se mélangent pas, et chacun demande l'accord de la personne. Le super administrateur garde un compte à part | Le personnel a aussi ses enfants à l'école, et des directeurs enseignent ; ne pas imposer une seconde adresse | SCRUM-40, SCRUM-41, [`spaces.md`](api-contracts/spaces.md) |
| Une école désactive un compte | Elle ne coupe que **son** accès ; le compte se ferme quand plus aucune école n'en laisse un | Une école ne doit pas décider pour une autre | SCRUM-38, SCRUM-39, [`api-tenants-users.md`](api-tenants-users.md) |
| Désactiver un compte coupe tout | La direction coupe ou rouvre **un seul rôle** ; désactiver tout le compte reste possible | Demande du porteur du projet | SCRUM-41, [`spaces.md`](api-contracts/spaces.md) |
| Demande d'assistance : question, réponse, clôture par l'école | **Échange suivi jusqu'à l'accord des deux parties** | Demande du porteur du projet | SCRUM-21, [`api-parent.md`](api-parent.md#4-demandes-dassistance) |
| API hébergée chez Render ou Railway | Un seul serveur (VPS) avec Docker | Coût et maîtrise des données. Choix du porteur du projet le 27/12/2026, fournisseur à choisir | SCRUM-36, [`deploiement-vps.md`](deploiement-vps.md) |

## Fonctions ajoutées

| Ajout | Pourquoi | Ticket, détail |
|---|---|---|
| Notifications et demandes d'assistance : école affichée, filtre des notifications par école | Le parent doit savoir de quelle école vient un message | SCRUM-38, [`parent.md`](api-contracts/parent.md) |
| Mots aux parents écrits par un enseignant, **validés par la direction** avant d'être visibles ; plusieurs mots à la fois | Demande du porteur du projet | SCRUM-21, [`api-parent.md`](api-parent.md#5-mots-aux-parents) |
| Notification au parent quand un paiement est annulé | Éviter une surprise sur le reste à payer | SCRUM-21, [`api-parent.md`](api-parent.md#3-notifications) |
| Réglages de l'établissement plus nombreux | Chaque école a ses règles | SCRUM-33, [`api-school-settings.md`](api-school-settings.md) |
| Nouvelle page d'accueil publique | Présenter le produit aux écoles | SCRUM-37 |
| Référencement, image de partage, en-têtes de sécurité et vraie page 404 | Préparer la mise en ligne du site public | SCRUM-42, [`site-public.md`](site-public.md) |
| Quatre documents légaux publics et message sur les cookies | Informer les visiteurs et les familles avant la mise en ligne | SCRUM-42, [`site-public.md`](site-public.md#documents-légaux) |
| Fiche « Éditeur du site » dans les paramètres du super administrateur | Remplir les documents légaux sans modifier le code. Demande du porteur du projet | SCRUM-42, [`legal.md`](api-contracts/legal.md) |
| Première connexion d'un parent : conditions à accepter, et choix pour la photo, **enfant par enfant** | Garder la preuve de l'accord. **Un refus supprime la photo de cet enfant** et empêche l'école d'en ajouter | SCRUM-42, [`legal.md`](api-contracts/legal.md) |
| Page « Licences » : composer les offres en glissant des modules, avec « Contient tout de la licence X » | Préparer la vente par licence. Demande du porteur du projet. **Rien n'est encore appliqué aux écoles** | SCRUM-43, [`licences.md`](api-contracts/licences.md) |
| Tableau de bord global du super administrateur (usage, déclic, écoles à appeler, qualité par module), et paramètres globaux séparés de ceux d'une école | Voir toutes les écoles avant d'en choisir une, et améliorer l'application. Demande du porteur du projet. Oblige à **compter l'usage** : ajouté à la politique de confidentialité | SCRUM-46, [`dashboards.md`](api-contracts/dashboards.md) |
| Taille maximale des fichiers, classes et fonctions, vérifiée par les tests | Garder un code lisible | [`regles-de-code.md`](regles-de-code.md) |
| Annulation d'un salaire par la direction, avec un motif | Corriger une erreur sans rien effacer ; le mois redevient payable | SCRUM-47, [`salaries.md`](api-contracts/salaries-ecarts.md) |
| Export du journal de caisse en CSV | Remettre les chiffres au comptable | SCRUM-47, [`reports-ecarts.md`](api-contracts/reports-ecarts.md) |
| Premier administrateur invité dès la création d'une école | L'école naît avec une direction | SCRUM-47, [`schools-users.md`](api-contracts/schools-users.md) |
| Modèles de l'école : elle importe son bulletin et sa carte d'élève (PDF ou image, vierge **ou déjà rempli**) et place les informations dessus. Des caches effacent l'ancien contenu | Garder les documents que les familles connaissent. Demande du porteur du projet. Ajoute une bibliothèque de lecture des PDF (`pypdfium2`) | SCRUM-44, [`document-templates.md`](api-contracts/document-templates.md) |
| Cartes d'élève : impression d'une classe ou d'élèves choisis, sur des feuilles A4 à découper | Demande du porteur du projet | SCRUM-44, [`document-templates.md`](api-contracts/document-templates.md) |
| Tableaux d'honneur : liste par classe, par séquence, trimestre ou année selon l'école, moyenne minimale par école ou par classe, impression, document de l'école importable | Demande du porteur du projet | SCRUM-45, [`honor-rolls.md`](api-contracts/honor-rolls.md) |
| Retrait d'un élève du tableau d'honneur par la direction, avec un motif | La moyenne ne dit pas tout, la conduite compte aussi | SCRUM-45, [`honor-rolls.md`](api-contracts/honor-rolls.md) |
| Emploi du temps saisi à la main : horaires, salles, cours, refus des doublons, changements à une date | Socle de l'appel et du pointage. Demande du porteur du projet | SCRUM-48, [`timetable.md`](api-contracts/timetable.md) |
| Espace parent de consultation dès l'offre Starter ; les échanges restent à partir de Standard | Demande du porteur du projet | SCRUM-48, [`plans.md`](plans.md) |
| Contrôles automatiques renforcés (secrets, migrations, mise à jour d'une base remplie, restauration) | Consolider la livraison | SCRUM-35, [`ci.md`](ci.md) |
| Deux projets Vercel : démo simulée publiée depuis une machine, application publiée par la CI | Garder la démo pour les écoles testeuses sans la mêler aux vraies données. Demande du porteur du projet | SCRUM-47, [`ci.md`](ci.md#publication-sur-vercel) |

## Points précisés

Le départ laissait un doute ; la règle est maintenant fixée.

| Sujet | Règle |
|---|---|
| Bulletin | Le parent le consulte, il **ne le télécharge jamais**. L'enseignant peut imprimer ceux de ses classes |
| Notes publiées | **Figées** : ni le barème ni la note de passage changés ensuite ne les modifient |
| Pension | Une tranche se paie en autant de versements que voulu |
| Caisse et parent | Personne n'encaisse à la caisse pour son propre enfant : la direction le fait (SCRUM-41) |
| Direction qui enseigne | Elle peut valider ses propres notes ; le journal de l'école le mentionne (SCRUM-41) |
| Salaire d'un enseignant | Un seul versement par mois |
| Enseignant et parent dans la même classe | Il peut noter son propre enfant ; la direction en est avertie avant de valider (SCRUM-47) |
| Caissier qui enseigne | Il ne peut pas enregistrer son propre salaire : la direction le fait (SCRUM-47) |
| Offre de l'école et accords du parent | L'accord et le refus de la photo restent possibles quelle que soit l'offre (SCRUM-47) |
| Pays de lancement | Cameroun |
| Page « Mes salaires » de l'enseignant | Il voit ses versements, le motif d'une annulation et son salaire mensuel, et télécharge un reçu en PDF. Le motif et le salaire mensuel lui étaient cachés avant (SCRUM-47) |
| Photo sur le bulletin | Elle est imprimée aussi sur le bulletin d'EduManage, sauf refus d'un parent pour cet enfant (SCRUM-44) |
| Tableau d'honneur et parent | Il voit que son enfant y est, **sans télécharger le document**. Un retrait et son motif ne lui sont jamais montrés (SCRUM-45) |
| Moyenne minimale changée | Les listes déjà créées gardent la leur ; la direction applique la nouvelle elle-même (SCRUM-45) |
| Motif d'un changement de cours | Lu par la direction seulement : il peut parler de la santé d'un enseignant (SCRUM-48) |
| Emploi du temps modifié en cours d'année | Il vaut aussi pour les semaines passées à l'écran. Les dates de validité prévues au départ ne sont pas reprises : chaque appel gardera sa propre trace (SCRUM-48) |
| Appel par demi-journée | Réglage de l'école : matin et après-midi (au départ), ou à chaque cours. La demande initiale ne prévoyait que l'appel par cours (SCRUM-49) |
| Seuil de retard | Fixé par la direction, pas par l'enseignant : 10 minutes au départ (SCRUM-49) |
| Appel fait par la direction | Possible à la place de l'enseignant, aussi pour un jour passé (SCRUM-49) |
| Motif proposé par un parent | À partir de Standard : en Starter, l'espace parent est en lecture seule (SCRUM-49) |
| Pièce jointe d'une absence | Photo PNG ou JPG seulement, pas de PDF (SCRUM-49) |
| Appels du jour dans « Mes cours » | L'enseignant ouvre l'appel depuis une liste ajoutée à cette page, absente des maquettes (SCRUM-49) |
| Décision sur un motif | La direction peut la changer après coup, avec une réponse facultative au parent (SCRUM-49) |
| QR des salles | Il contient un code tiré au hasard, gardé par le serveur, au lieu d'une signature : même protection, et les affiches restent valables si les clés du serveur changent (SCRUM-50) |
| Pointage éteint au départ | Chaque école l'active elle-même. Rien n'est attendu avant ce jour (SCRUM-50) |
| Pointage par demi-journée | Réglage de l'école : matin et après-midi (au départ), ou à chaque cours (SCRUM-50) |
| Autre salle scannée | L'arrivée est notée et signalée à la direction, jamais bloquée (SCRUM-50) |
| Un téléphone pour deux enseignants | Refusé dans une même école : un collègue ne peut pas pointer pour un autre (SCRUM-50) |
| Pointage sans réseau | Le téléphone garde l'arrivée et l'envoie plus tard. Il ne sait pas dire si c'est la bonne salle : le serveur contrôle à l'envoi (SCRUM-51) |
| Ouverture de l'appel | Avec le pointage actif, l'appel s'ouvre 10 minutes avant le cours, comme lui (SCRUM-50) |
| Arrivée d'un directeur qui enseigne | Il peut noter la sienne ; l'historique montre son nom (SCRUM-50) |
| Jours fériés et congés | EduManage ne les connaît pas : ces jours affichent « Pas de pointage », sauf si les cours sont annulés (SCRUM-50) |
| Contrat et taux horaire | Dans toutes les offres. Le calcul de la paie à partir des heures demande l'offre Premium (SCRUM-50, SCRUM-53) |
| Cookie du téléphone de pointage | Troisième cookie, gardé 400 jours sur le téléphone d'un enseignant ; les pages « Cookies » et « Confidentialité » le disent. **Texte à faire relire avec les autres pages légales** (SCRUM-50) |
| Accès à la caméra | Autorisé pour le site lui-même, afin de lire les QR. Les images restent dans le téléphone (SCRUM-50) |
| Données d'élèves sur le téléphone | Noms, photos et codes de carte des classes de l'enseignant, gardés sept jours ou jusqu'à la déconnexion. Les pages « Cookies » et « Confidentialité » le disent. **Texte à faire relire avec les autres pages légales** (SCRUM-51) |
| Nouvelle carte chaque année | Le QR change à chaque année scolaire et après une perte. La carte est créée à la première impression (SCRUM-51) |
| Cartes déjà imprimées | Elles n'ont pas de QR : à réimprimer (SCRUM-51) |
| Carte inconnue ou remplacée | Elle est refusée à l'écran mais ne bloque jamais l'appel : l'enseignant note l'élève à la main, « sans carte » (SCRUM-51) |
| Appel à la main sans réseau | Possible dans toutes les offres ; le scan des cartes à partir de Standard (SCRUM-51) |
| Appel fait des deux côtés | Si la direction l'a fait pendant la coupure, le sien reste. Celui du téléphone est refusé et l'enseignant le voit (SCRUM-51) |
| Heure du téléphone | Elle compte sans réseau. La direction voit une indication si l'horloge est décalée ou si l'envoi arrive plus de 48 h après ; au-delà de 30 jours, l'envoi est refusé (SCRUM-51) |
| Retirer un scan | Bouton « Retirer » dans la liste des élèves scannés, absent des maquettes (SCRUM-51) |
| Aperçu des cartes et modèles | Un texte trop long est réduit à l'écran, comme dans le PDF (SCRUM-51) |
| Prénom sur l'écran verrouillé | L'alerte montre le prénom de l'enfant. Le parent peut choisir un message discret, appareil par appareil (SCRUM-52) |
| Appel corrigé après une alerte | Un second message rassure le parent si l'enfant était présent (SCRUM-52) |
| Appel fait pour un jour passé | Message dans EduManage seulement : le téléphone ne sonne pas (SCRUM-52) |
| Absences répétées | Signalées à partir de 10 heures non justifiées dans la séquence, nombre modifiable, puis à chaque nouveau palier (SCRUM-52) |
| Constat réglé seul | Il quitte la liste sans action de la direction. Un constat traité peut être remis à traiter ; ce bouton n'est pas dans les maquettes (SCRUM-52) |
| Jour sans appel ni arrivée | Aucun cours sans pointage ni appel non fait n'est signalé : EduManage ne connaît pas les jours fériés (SCRUM-52) |
| Alertes sur un ordinateur | Possibles aussi, avec les mêmes choix que sur un téléphone (SCRUM-52) |
| Déconnexion du parent | Elle arrête les alertes de l'appareil, pour ne pas prévenir la mauvaise famille (SCRUM-52) |
| Arrivée trop tardive | Un vacataire arrivé plus de 60 minutes après le début n'est pas compté ; délai modifiable, et la direction peut valider à la main (SCRUM-53) |
| Retenue sur un salaire fixe | Éteinte au départ. Elle ne concerne que les cours non faits, jamais les retards, et demande toujours une décision. **Vérifier avec un juriste du travail avant de l'activer dans une école** (SCRUM-53) |
| Paiement avec des heures en attente | Refusé : la direction décide d'abord de chaque cours (SCRUM-53) |
| Montant d'un vacataire | Calculé, non modifiable. Celui d'un permanent peut encore être ajusté : l'écart est écrit sur le reçu (SCRUM-53) |
| Cours validé après le versement du mois | Payé avec le salaire suivant, sur une ligne à part (SCRUM-53) |
| Erreur sur une heure payée | Corrigée cours par cours, avec un motif lu par l'enseignant ; ce bouton n'est pas dans les maquettes (SCRUM-53) |
| Salaire annulé | Ses heures redeviennent modifiables, sauf si un salaire suivant les a déjà corrigées (SCRUM-53) |
| Direction payée à l'heure | Un directeur qui enseigne peut valider ses propres heures ; le journal de l'école le mentionne (SCRUM-53) |
| Super administrateur et paie | Il lit les heures mais ne décide ni heure ni retenue (SCRUM-53) |
| Accueil de la vraie version | « Se connecter » remplace « Tester la démo ». Aucune inscription libre : l'école ouvre les comptes (SCRUM-56) |
| Photo d'un justificatif d'absence | Peut toucher à la santé : décrite dans « Confidentialité ». Gardée avec le dossier de l'élève, sans suppression automatique. **Durée à faire valider par le juriste** (SCRUM-56) |
| Nouvelle année par questions | Un assistant de 18 questions remplace la création à la main, avec le passage des élèves (SCRUM-54) |
| Élève sans moyenne complète | S'il manque une séquence publiée, rien n'est décidé à sa place (SCRUM-54) |
| Admis sous la moyenne | Possible avec un motif, gardé par l'école et non montré au parent (SCRUM-54) |
| Cours sans enseignant | Ils attendent hors de l'emploi du temps et y entrent dès qu'un enseignant est affecté à la classe (SCRUM-54) |
| Impayés d'une année archivée | Ils restent payables, et un paiement s'y annule encore. Avant, une année archivée bloquait la caisse (SCRUM-54) |
| Impayés plus réclamés | Cachés au parent sans être effacés ; la direction peut y revenir (SCRUM-54) |
| Années passées | Le parent relit les résultats et la pension de chaque année (SCRUM-54) |
| Dates des tranches | La maquette proposait « Non, je les fixerai plus tard ». Une tranche a toujours une date : la direction la choisit tout de suite (SCRUM-54) |
| Une seule année à la fois dans les écrans | Classes, mots aux parents, notes et fiches ne proposent que les classes de l'année en cours. Sans cela, celles de l'année à venir s'y mêlaient (SCRUM-54) |
| Élève pas réinscrit | Sa fiche affiche « Pas inscrit cette année » et s'enregistre sans classe. Avant, la première classe de la liste était choisie à sa place (SCRUM-54) |
| Aide dans l'application | Une page « Aide » par rôle, avec des guides illustrés et imprimables. Elle remplace un manuel séparé (SCRUM-29) |
| Guide « Annuler un paiement » | Chez la direction et non chez la caisse, qui n'a pas le droit d'annuler (SCRUM-29) |
| Absence annoncée à l'avance par un parent | N'existe pas : le guide parle seulement de justifier une absence déjà notée, et renvoie vers Assistance (SCRUM-29) |
| Ouverture du compte d'un enseignant ou d'un parent | Case « Envoyer une invitation » dans les formulaires, ou bouton « Inviter » sur la fiche. Cochée d'office pour un enseignant, et pour un nouveau parent dès qu'il a une adresse e-mail (SCRUM-55) |
| Invitations après un import Excel | Rien ne part sans l'accord de la direction, demandé une seule fois à la fin (SCRUM-55) |
| Gros imports | Au-delà de 120 demandes par minute, l'application patiente et reprend. Avant, les lignes suivantes échouaient (SCRUM-55) |
| Année créée à la main | Le passage des élèves fonctionne aussi vers elle (SCRUM-54) |
| Services de Google, Apple, Mozilla et Microsoft | Ils acheminent les alertes, chiffrées. Les pages « Cookies » et « Confidentialité » le disent. **Texte à faire relire avec les autres pages légales** (SCRUM-52) |
| Bilan financier | Onglet « Bilan » de la Finance, avec un export mois par mois (SCRUM-47) |
| Identité de l'école | La direction envoie le logo, le cachet et la signature depuis les Paramètres (SCRUM-47) |

## Prévu, pas encore fait

| Sujet | État |
|---|---|
| Alertes par WhatsApp et SMS | Hors de SCRUM-52, sans ticket |
| Établissements secondaires et universités | Après l'analyse du porteur du projet. La limite de deux enseignants par classe ne vaudra que pour le primaire |
| Application des licences aux écoles | Après les offres du porteur du projet. Les limites actuelles ([`plans.md`](plans.md)) restent appliquées |
| Branchement du frontend sur la vraie API | Prêt : la CI construit l'application sans données simulées. Attend le serveur et le nom de domaine ([`ci.md`](ci.md#publication-sur-vercel)) |
