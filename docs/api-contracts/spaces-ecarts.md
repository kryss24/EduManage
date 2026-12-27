# Précisions du backend sur le contrat `spaces.md` (SCRUM-40, SCRUM-41)

Tout le contrat est en place. Ce qu'il ne disait pas :

| Sujet | Backend | Raison |
|---|---|---|
| `GET /api/auth/me/` avec l'école d'un poste retiré | Rend l'école par défaut du rôle ; les autres routes répondent `404` | La page doit pouvoir relire la session pour proposer un autre poste |
| `X-School-Id` envoyé par la direction ou la caisse | N'est plus ignoré : `404` si elle n'y a pas ce rôle | Un poste est un rôle **dans une école** |
| Identifiant de la ligne dans `/api/users/` | Celui du compte, même pour une proposition sans réponse | Une ligne par personne ; couper et rouvrir gardent la même adresse |
| Proposition à une personne qui a déjà un rôle dans cette école | Sa ligne garde le nom déjà connu de l'école, le nouveau rôle s'y ajoute | Une ligne par personne |
| `grades_to_enter` | Ne compte que les matières où la saisie est ouverte | Une séquence soumise n'attend plus rien de l'enseignant |
| `role` changé par `PATCH /api/users/{id}/` | `409 role_linked_to_profile` dès que la personne a un autre accès, ici ou ailleurs | Un autre rôle s'ajoute avec son accord, il ne remplace pas |
| `own_grades` dans l'historique | Présent sur chaque étape, vrai seulement pour `VALIDATED` | Forme constante |
| Mots aux parents d'une personne qui dirige et enseigne | Le rôle ouvert au moment d'écrire est enregistré : la direction signe pour l'école, l'enseignant de son nom. Au poste d'enseignant, ses mots de direction n'apparaissent pas | Le compte ne suffit plus à le savoir |
| `deactivate_account` sur la fiche d'un enseignant | Ne coupe que le rôle enseignant, comme `/api/users/{id}/roles/TEACHER/deactivate/` | Même règle depuis les deux écrans |
| Premier administrateur saisi avec une nouvelle école (`POST /api/schools/`) | Une adresse déjà connue y reste refusée : créer l'école, puis proposer le poste dans ses comptes | L'école aurait sinon, sans le dire, une direction qui n'a pas encore accepté |
