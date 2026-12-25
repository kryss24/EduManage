# Écarts entre le contrat `students.md` et le backend (SCRUM-12)

## Réponses aux points à valider
1. `is_active` existe et est toujours renvoyé.
2. Au moins un tuteur est exigé, à la création comme au retrait.
3. Matricule : `MAT-AAAA-NNNNN`.
4. Un tuteur est réutilisé par son téléphone, **espaces ignorés**.

## Différences
| Sujet | Backend | Raison |
|---|---|---|
| `photo_url` | Chemin `/api/students/{id}/photo/?v=...`, avec jeton obligatoire | Photos de mineurs : jamais d'adresse publique |
| `current_enrollment` | `null` si l'élève n'est pas inscrit cette année | Les données simulées montrent une ancienne inscription |
| Deux tuteurs avec le même téléphone dans un envoi | `400` | Les données simulées ignorent le second sans le dire |
| Même classe renvoyée dans `PATCH` | Aucun effet, même si l'année est archivée | Permet de corriger la fiche d'un ancien élève |
| Changement de classe d'un élève noté | `409 student_has_grades` | Ses notes portent sur les matières de sa classe |
| Vue d'un parent | Sa seule fiche de tuteur, pas de coordonnées d'enseignant | Protéger les autres adultes, dont l'autre parent |

## Ajouts
- `warnings` dans les réponses d'écriture, `create_account` pour un tuteur.
- `GET` et `PATCH /api/guardians/{id}/`, `has_account`.
- Codes `classroom_full`, `plan_quota_exceeded`, `guardian_phone_exists`, `image_dimensions_too_large`.

## À faire côté frontend au moment du branchement
- Télécharger les photos avec le jeton, puis les afficher (`URL.createObjectURL`).
- Afficher `warnings` et les nouveaux codes `409`.
- Corriger le nom d'un tuteur par `PATCH /api/guardians/{id}/` : dans `PATCH /api/students/{id}/`, un tuteur connu garde son nom.
