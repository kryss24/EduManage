# Contrat — Modèles de l'école : bulletin, carte d'élève et tableau d'honneur

- **Statut** : livré par le backend et les écrans (`SCRUM-44`, tableau d'honneur `SCRUM-45`).
- **But** : l'école importe son propre bulletin et sa propre carte d'élève, puis place dessus le nom, la photo, les notes, etc. Sans modèle, les documents d'EduManage restent utilisés.

## 1. Routes

| Route | Droits |
|---|---|
| `GET`, `POST /api/document-templates/` | `school_settings` niveau A |
| `GET`, `PATCH`, `DELETE /api/document-templates/{id}/` | idem |
| `POST /api/document-templates/{id}/use/` | idem |
| `POST /api/document-templates/use-standard/` avec `{ "kind" }` | idem ; revient au document d'EduManage |
| `GET /api/document-templates/{id}/pages/{side}/` | idem ; `side` : `front` ou `back` ; image JPEG, jeton obligatoire |
| `GET /api/document-templates/{id}/example/` | idem ; PDF avec un élève fictif |
| `POST /api/student-cards/print/` | `students` niveau A ; PDF |

Une autre école : `404`.

## 2. Import

`multipart/form-data` : `kind` (`report_card`, `student_card` ou `honor_roll`), `file`, `back` (verso d'une carte, facultatif), `name` (facultatif).

- PDF, PNG ou JPEG reconnus **au contenu**, 4 Mo en tout. Un bulletin et un tableau d'honneur ont une page ; une carte en a une ou deux.
- **Le document peut être vierge ou déjà rempli** : voir « Effacer » plus bas.
- Le fichier reçu n'est pas gardé : chaque page devient une image JPEG. Format A4 ou carte (85,6 × 54 mm), en hauteur ou en largeur selon le fichier.
- Dix modèles au plus par type de document.

Refus `400` : `invalid_image_format`, `too_many_pages`, `file_too_large`, `missing_file`. Refus `409` : `template_limit`.

## 3. Zones

Une zone est une information et son emplacement, en **millimètres** depuis le coin en haut à gauche :

`{ key, side, x, y, width, height, size, bold, align, color, cover }`

| Groupe | `key` | Bulletin | Carte | Tableau d'honneur |
|---|---|---|---|---|
| Élève | `student_name` | Obligatoire | Obligatoire | Obligatoire |
| | `matricule` | Oui | Obligatoire | Oui |
| | `classroom` | Obligatoire | Oui | Oui |
| | `birth_date` | | Oui | |
| | `photo` | Oui | Obligatoire | Oui |
| | `qr_code` | | Oui | |
| Résultats | `marks` | Obligatoire | | |
| | `average` | Obligatoire | | Oui |
| | `rank` | Oui | | Oui |
| | `appreciation` | Oui | | |
| École | `school_name`, `logo`, `year` | Oui | Oui | Oui |
| | `school_contact` | | Oui | |
| | `period` | Obligatoire | | Obligatoire |
| | `issued_on` (lieu et date) | | | Oui |
| Signatures | `head_signature` | Oui | Oui | Oui |
| | `teacher_signature` | Oui | | Oui |
| Document déjà rempli | `mask` | Oui, plusieurs fois | Oui, plusieurs fois | Oui, plusieurs fois |

Le tableau des notes (`marks`) a en plus `columns` (`[{ key, width }]`), `header`, `borders` et `row_height`. Colonnes : `subject`, `teacher`, `value`, `coefficient`, `points`, `class_average`, `appreciation`. Sa largeur est celle de ses colonnes.

Une information se place une seule fois, sauf `mask`. 60 zones au plus. Une zone qui dépasse du document est refusée (`400`).

Le QR (`qr_code`) est carré, de 18 mm au moins, sur un fond blanc ajouté automatiquement. Il n'est imprimé que si l'offre a le scan ([`badges.md`](badges.md)).

### Effacer ce qui est déjà écrit

- `cover` : couleur qui recouvre le document sous la zone ; `null` ne recouvre rien. L'écran propose la couleur du papier à cet endroit.
- `mask` : un cache, qui efface sans rien écrire. `cover` y est obligatoire.

Ces endroits sont **peints dans l'image elle-même** : l'ancien texte n'est pas dans le PDF imprimé, même caché. Le document importé, lui, reste entier dans l'éditeur, visible de la direction seulement, pour pouvoir déplacer les caches.

## 4. Mise en service

- `PATCH` enregistre un **brouillon** : rien ne change pour les documents imprimés.
- `use` fige les zones dans une version et la met en service. Il manque une information obligatoire : `409 template_incomplete`, avec `missing`.
- Un seul modèle utilisé par type de document.
- **Un bulletin publié garde le modèle de sa publication**, même si l'école en change ou le supprime ensuite.

Réponse : `id`, `kind`, `name`, `width`, `height`, `pages`, `zones`, `missing_zones`, `is_used`, `has_unused_changes`, `created_at`.

## 5. Cartes d'élève

`{ classroom, students?, both_sides, per_page, crop_marks }` : `students` absent, toute la classe ; `per_page` vaut 10 ou 8. Les versos sont placés pour une impression recto verso sur le grand côté.

## 6. Photo

Elle est imprimée sur la carte et sur le bulletin, celui d'EduManage compris. Un parent a refusé pour cet enfant, ou il n'a pas de photo : sa place reste vide.

Le parent **voit** les résultats de son enfant, il ne télécharge ni bulletin ni carte.
