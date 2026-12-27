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
| Un compte a un seul rôle | **Un compte par personne**, avec un ou plusieurs rôles : direction, caisse, enseignant, parent, dans une ou plusieurs écoles. Un seul s'ouvre à la fois, leurs droits ne se mélangent pas, et chacun demande l'accord de la personne. Le super administrateur garde un compte à part. Direction et caisse : écrans prêts, backend à faire | Le personnel a aussi ses enfants à l'école, et des directeurs enseignent ; ne pas imposer une seconde adresse | SCRUM-40, SCRUM-41, [`spaces.md`](api-contracts/spaces.md) |
| Une école désactive un compte parent ou enseignant | Elle ne coupe que **son** accès ; le compte se ferme quand plus aucune école n'en laisse un | Une école ne doit pas décider pour une autre | SCRUM-38, SCRUM-39, [`api-tenants-users.md`](api-tenants-users.md) |
| Désactiver un compte coupe tout | La direction coupe ou rouvre **un seul rôle** ; désactiver tout le compte reste possible. Écran prêt, backend à faire | Demande du porteur du projet | SCRUM-41, [`spaces.md`](api-contracts/spaces.md) |
| Demande d'assistance : question, réponse, clôture par l'école | **Échange suivi jusqu'à l'accord des deux parties** | Demande du porteur du projet | SCRUM-21, [`api-parent.md`](api-parent.md#4-demandes-dassistance) |
| API hébergée chez Render ou Railway | Un seul serveur (VPS) avec Docker | Coût et maîtrise des données. **À valider** | SCRUM-36, [`deploiement-vps.md`](deploiement-vps.md) |

## Fonctions ajoutées

| Ajout | Pourquoi | Ticket, détail |
|---|---|---|
| Notifications et demandes d'assistance : école affichée, filtre des notifications par école | Le parent doit savoir de quelle école vient un message | SCRUM-38, [`parent.md`](api-contracts/parent.md) |
| Mots aux parents écrits par un enseignant, **validés par la direction** avant d'être visibles ; plusieurs mots à la fois | Demande du porteur du projet | SCRUM-21, [`api-parent.md`](api-parent.md#5-mots-aux-parents) |
| Notification au parent quand un paiement est annulé | Éviter une surprise sur le reste à payer | SCRUM-21, [`api-parent.md`](api-parent.md#3-notifications) |
| Réglages de l'établissement plus nombreux | Chaque école a ses règles | SCRUM-33, [`api-school-settings.md`](api-school-settings.md) |
| Nouvelle page d'accueil publique | Présenter le produit aux écoles | SCRUM-37 |
| Taille maximale des fichiers, classes et fonctions, vérifiée par les tests | Garder un code lisible | [`regles-de-code.md`](regles-de-code.md) |
| Contrôles automatiques renforcés (secrets, migrations, mise à jour d'une base remplie, restauration) | Consolider la livraison | SCRUM-35, [`ci.md`](ci.md) |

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

## Prévu, pas encore fait

| Sujet | État |
|---|---|
| Établissements secondaires et universités | Après l'analyse du porteur du projet. La limite de deux enseignants par classe ne vaudra que pour le primaire |
| Branchement du frontend sur la vraie API | Après la validation de la démonstration par les écoles testeuses |
