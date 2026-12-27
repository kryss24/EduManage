# Écarts entre le contrat `spaces.md` et le backend (SCRUM-40, SCRUM-41)

## À faire dans le backend (SCRUM-41)

Le contrat est en avance : la direction et la caisse ont encore un rôle unique dans l'API.

| Sujet | Backend actuel | Attendu |
|---|---|---|
| `GET /api/spaces/` | `teacher.schools`, parent et enseignant seulement | `posts`, tous les rôles sauf `SUPER_ADMIN` |
| Connexion et `me` | `spaces`, `pending_spaces` | `posts` en plus, direction et caisse comprises |
| `/api/post-requests/{id}/accept/` et `/api/post-requests/{id}/refuse/` | Absentes | À créer |
| `POST /api/users/` avec une adresse connue | Refus | Proposition, même réponse que pour un nouveau compte |
| Paiement pour son propre enfant | Permis à la caisse | `403 own_child_payment`, `reserved_to_direction` |
| `/api/users/{id}/roles/{role}/deactivate/` et `/api/users/{id}/roles/{role}/activate/` | Absentes ; seul le rôle enseignant se coupe à part, sur sa fiche | À créer, avec `closed_roles` dans `/api/users/` |
| Validation de ses propres notes | Permise, sans mention | `own_grades` |

## Précisions (SCRUM-40)


| Sujet | Backend | Raison |
|---|---|---|
| Page des comptes de la direction | `/api/users/` montre une ligne par compte, avec un champ de plus, `roles` : les rôles donnés par **cette** école. `role` reste le premier | L'identifiant de la ligne est celui du compte |
| Désactiver un compte | `/api/users/{id}/deactivate/` coupe tout ce que l'école a donné ; `deactivate_account` sur la fiche de l'enseignant ne coupe que l'espace enseignant | Remplacé par la coupure d'un seul rôle quand le backend de SCRUM-41 sera prêt |
