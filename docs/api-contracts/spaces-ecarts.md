# Écarts entre le contrat `spaces.md` et le backend (SCRUM-40)

**Aucun écart de routes ni de champs.** Deux précisions :

| Sujet | Backend | Raison |
|---|---|---|
| Page des comptes de la direction | `/api/users/` montre une ligne par compte, avec un champ de plus, `roles` : les rôles donnés par **cette** école. `role` reste le premier | L'identifiant de la ligne est celui du compte |
| Désactiver un compte | `/api/users/{id}/deactivate/` coupe tout ce que l'école a donné ; `deactivate_account` sur la fiche de l'enseignant ne coupe que l'espace enseignant | La page des comptes n'a qu'un bouton |
