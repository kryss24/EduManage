# Écarts entre le contrat `school-notices.md` et le backend (SCRUM-21)

| Sujet | Backend | Raison |
|---|---|---|
| Liste | Paginée, 20 par page, avec un filtre `status` | Taille bornée ; `results` ne change pas |
| Date de fin déjà passée à la création | `400` | Le mot ne serait jamais affiché |
| Classe d'une année terminée | `400` | Le contrat demande la classe actuelle |
| Élèves partis | Leurs parents ne comptent pas parmi les destinataires d'un mot de classe ou d'école | Ils ne sont plus concernés |
| Offre sans espace parent | `403 plan_feature_unavailable` pour écrire et publier | Aucun parent ne le lirait |

## À faire côté frontend au moment du branchement
- Page suivante dans la liste de la direction, et filtre « À valider ».
- Traduire `notice_changed`, `notice_already_published` et `notice_expired`.
