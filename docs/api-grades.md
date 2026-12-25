# API — Notes et moyennes (SCRUM-16)

Contrat d'origine : [`api-contracts/grades.md`](api-contracts/grades.md) ; différences : [`grades-ecarts.md`](api-contracts/grades-ecarts.md).

Notes et moyennes sont des **nombres JSON** sur 20. Les règles de calcul sont **à valider par l'école** : voir [`modele-donnees.md`](modele-donnees.md#règles-de-calcul-à-valider-par-lécole).

## 1. Droits (`grades`)

| Rôle | Accès |
|---|---|
| `SCHOOL_ADMIN`, `SUPER_ADMIN` (avec `X-School-Id`) | Tout |
| `TEACHER` | Écrit dans ses matières ; lit les moyennes et les notes de toutes ses classes |
| `PARENT`, `CASHIER` | Aucun (`403`). Les parents auront leurs propres routes (B5c) |

Pour un enseignant, la matière d'un collègue de la même classe renvoie `403`, une autre classe `404`.

## 2. Routes

| Méthode et route | Effet |
|---|---|
| `GET /api/grades/grid/?subject=&sequence=` | Élèves de la classe, leur note dans la matière et leur moyenne de la séquence |
| `PUT /api/grades/grid/` | Enregistre la grille, ligne par ligne |
| `GET /api/grades/subject-statuses/` | Avancement par matière. `classroom` et `sequence` facultatifs |
| `GET /api/grades/records/` | Notes enregistrées et leur synthèse. Filtres `classroom`, `subject`, `sequence`, `student` ; `search` ; `ordering` : `student__last_name`, `value`, `subject__name` |
| `GET /api/students/{id}/grades/` | Notes d'un élève. Filtres `academic_year`, `sequence`, `subject` |
| `GET /api/classrooms/{id}/grades-summary/` | Moyenne de chaque élève et courbe de la classe |

Sans `sequence`, c'est la dernière séquence commencée ; avant la rentrée, la première.

## 3. Enregistrer une grille

- Chaque ligne est **acceptée ou refusée seule** : les lignes valides sont enregistrées même si d'autres sont en erreur. La réponse est `200`, avec un résultat par ligne, dans l'ordre reçu. Une panne pendant l'écriture annule toute la grille.
- `value: null` efface la note. Une clé `value` absente est une erreur (`400`), jamais un effacement.
- Chaque ligne acceptée contient la moyenne recalculée de l'élève (**NOTE-01**). Aucune moyenne n'est stockée.
- Une note inchangée est acceptée sans être réécrite, même si l'école a changé de précision depuis. Renvoyer la même grille ne change donc rien.
- 500 lignes au plus.

| `code` d'une ligne | Cas |
|---|---|
| `invalid_value` | Pas un nombre |
| `out_of_range` | Hors de 0 à 20 |
| `invalid_step` | Pas un multiple de la précision de l'école |
| `not_enrolled` | Élève absent de la classe, ou désactivé |
| `duplicate_student` | Élève présent plusieurs fois : aucune de ses lignes n'est enregistrée |

| Refus de toute la grille | Cas |
|---|---|
| `400` | Corps mal formé, ou séquence d'une autre année que la classe |
| `409 year_archived`, `409 year_not_active` | Seule l'année en cours se note |
| `409 sequence_locked` | Séquence soumise, validée ou publiée (B4b) |

Deux enregistrements simultanés passent l'un après l'autre (verrou sur l'année scolaire) ; le dernier l'emporte.

## 4. Statut de saisie

`NOT_STARTED`, `PARTIAL` ou `COMPLETE`, selon les élèves **actifs** inscrits. Un élève désactivé sort de la grille, des effectifs et des moyennes de classe ; ses notes restent dans sa fiche.

## 5. Suite (B4b)

`apps/grades/workflow.py` est le seul fichier à brancher : `workflow_status` y renvoie toujours `OPEN`. Le refus d'écrire et `can_edit` en dépendent déjà et sont testés.

## 6. Audit

`save_grades` : matière, séquence, nombre de notes créées, modifiées, effacées et refusées. Aucune valeur : le journal ne permet donc pas de retrouver une ancienne note.

## 7. Limites

- La saisie n'est pas bloquée pour une séquence qui n'a pas commencé.
- Changer un coefficient change aussitôt toutes les moyennes de l'année. Une séquence publiée sera figée (B4b).
