# API — Élèves, inscriptions, tuteurs et photos (SCRUM-12)

Contrat d'origine : [`api-contracts/students.md`](api-contracts/students.md) ; différences : [`students-ecarts.md`](api-contracts/students-ecarts.md).

## 1. Droits

| Rôle | Accès |
|---|---|
| `SCHOOL_ADMIN`, `SUPER_ADMIN` (avec `X-School-Id`) | Tout, dans l'école |
| `TEACHER` | Lecture des élèves de ses classes |
| `PARENT` | Lecture de ses enfants ; parmi les tuteurs, sa seule fiche ; nom des enseignants sans leurs coordonnées |
| `CASHIER` | Aucun |

`/api/guardians/` est réservé à la direction. Un élève hors de portée renvoie `404`, sa photo aussi.

## 2. Élèves

| Méthode et route | Effet |
|---|---|
| `GET /api/students/` | Liste paginée. Filtres `classroom`, `academic_year`, `gender`, `is_active` ; `search` (nom, prénom, matricule, nom ou téléphone d'un tuteur) ; `ordering` : `last_name`, `first_name`, `matricule`, `created_at` |
| `POST /api/students/` | Crée l'élève, son inscription et ses tuteurs. Tout ou rien |
| `GET`, `PATCH /api/students/{id}/` | Fiche, modification partielle (tout ou rien) |
| `DELETE /api/students/{id}/` | Pour une fiche créée par erreur seulement |

- **Matricule** : `MAT-AAAA-NNNNN`, où `AAAA` est l'année de rentrée. Attribué par le serveur, unique dans l'école, sans trou même si une création échoue. Un numéro n'est jamais réattribué.
- **Âge** : de 2 à 25 ans.
- **Classe** : à la création, une classe de l'année active. `PATCH classroom` change de classe dans la même année, ou inscrit pour une autre année non archivée (réinscription).
- **Places et quota** : seuls les élèves actifs comptent. `students_count` des classes suit la même règle.
- **Départ d'un élève** : `PATCH is_active: false` plutôt que la suppression. Sa place se libère ; le réactiver en redemande une.
- `current_enrollment` est l'inscription de l'année active, ou de `academic_year` si ce filtre est donné ; `null` si l'élève n'y est pas inscrit.
- Supprimer un élève conserve la fiche de ses tuteurs.

## 3. Tuteurs

| Méthode et route | Effet |
|---|---|
| `GET /api/guardians/`, `GET /api/guardians/{id}/` | Recherche par nom ou téléphone, fiche |
| `PATCH /api/guardians/{id}/` | Corrige la fiche, partagée par tous ses enfants ; `create_account` |
| `POST /api/students/{id}/guardians/` | Rattache un tuteur existant (`guardian_id`) ou décrit par ses coordonnées |
| `DELETE /api/students/{id}/guardians/{guardian_id}/` | Retire le lien |

- Un tuteur est reconnu **à son téléphone** dans l'école, espaces ignorés. Ses champs vides sont alors complétés, jamais remplacés.
- `PATCH guardians` sur un élève remplace la liste entière. Un élève garde toujours au moins un tuteur.
- **`create_account: true`** crée un compte `PARENT` et envoie l'invitation (adresse e-mail obligatoire). Un compte parent libre de l'école ayant la même adresse est relié. S'il existe dans **une autre école**, le parent doit d'abord accepter ; la réponse est la même, l'école n'en sait rien ([détail](api-parent.md#10-plusieurs-écoles)). Si l'offre n'inclut pas l'espace parent, le tuteur est créé sans compte et `warnings` l'explique.
- `has_account` accompagne chaque tuteur, y compris sur la fiche de l'élève. Il est vrai dès que le compte est demandé, même si le parent n'a pas encore répondu.
- Rattacher un tuteur qui a un compte lui donne **aussitôt** accès à l'élève : vérifier le numéro saisi.

## 4. Photo

| Méthode et route | Effet |
|---|---|
| `POST /api/students/{id}/photo/` | Champ `photo` en multipart ; renvoie `photo_url` |
| `GET /api/students/{id}/photo/` | Image JPEG |
| `DELETE /api/students/{id}/photo/` | Supprime la photo |

- PNG ou JPEG reconnus **à leur contenu**, 2 Mo, 8 000 pixels de côté et 24 mégapixels au plus.
- L'image est redressée, réduite à 400 × 400, redessinée et compressée sous 60 Ko. Le fichier d'origine n'est pas gardé : métadonnées et position GPS disparaissent.
- Stockée dans PostgreSQL, derrière `apps.academics.photo_storage` (seul fichier à changer pour un stockage objet).
- **Jamais d'adresse publique** : la route exige le jeton. Une balise `<img src>` ne l'envoie pas ; l'interface doit télécharger l'image avec le jeton. Limite : 600 photos par minute et par compte.

## 5. Erreurs

| Code | `code` | Cas |
|---|---|---|
| 400 | — | Champ invalide : `{ "<champ>": ["message"] }` ; pour `guardians`, le message nomme le tuteur concerné |
| 400 | `invalid_image_format`, `file_too_large`, `image_dimensions_too_large` | Photo refusée |
| 409 | `classroom_full` | Plus de place dans la classe |
| 409 | `plan_quota_exceeded` | Nombre d'élèves de l'offre atteint |
| 409 | `year_archived` | Année archivée |
| 409 | `student_has_grades` | Changement de classe d'un élève déjà noté |
| 409 | `student_has_dependencies` | Suppression d'un élève ayant des notes ou une scolarité archivée |
| 409 | `guardian_already_linked`, `last_guardian_required`, `guardian_phone_exists` | Tuteurs |

## 6. Audit

`create_student`, `update_student`, `delete_student`, `attach_guardian`, `detach_guardian`, `update_guardian`, `update_student_photo`, `delete_student_photo`. Seuls les noms des champs modifiés sont gardés, pas les données personnelles.
