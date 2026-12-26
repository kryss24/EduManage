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
| `409 sequence_locked` | Séquence soumise, validée ou publiée |

Deux enregistrements simultanés passent l'un après l'autre (verrou sur l'année scolaire) ; le dernier l'emporte, sauf avec `detect_conflicts`.

### Saisie hors connexion

Contrat complet : [`idempotence.md`](api-contracts/idempotence.md).

- **`Idempotency-Key`** (UUID, une par lot) : le même lot renvoyé rend la **première réponse**, sans réécriture ni nouvelle trace d'audit, même si la séquence a été soumise entre-temps. Facultatif pour une grille ordinaire, **obligatoire avec `detect_conflicts: true`** (`400` sinon). Même clé, autre lot : `409 idempotency_key_reused`.
- **Durée d'une clé : 48 h.** Au-delà, le lot est traité comme nouveau ; `base_updated_at` protège encore les notes changées.
- **`detect_conflicts: true`** : chaque ligne porte `base_updated_at`, la version que l'enseignant avait sous les yeux (`null` ou absent : pas de note). Une ligne en conflit n'est pas écrite, les autres le sont.

| `code` d'une ligne `conflict` | Cas |
|---|---|
| `newer_value` | La note a changé, est apparue ou a été effacée depuis, et sa valeur diffère de celle envoyée |
| `sequence_locked` | Séquence soumise, validée ou publiée |

`server_value` et `server_updated_at` décrivent la note en base (`null` s'il n'y en a plus). Un lot arrivé sur une séquence verrouillée ne crée aucune trace d'audit, puisque rien n'est enregistré. Une année archivée refuse toujours tout le lot (`409`).

## 4. Statut de saisie

`NOT_STARTED`, `PARTIAL` ou `COMPLETE`, selon les élèves **actifs** inscrits. Un élève désactivé sort de la grille, des effectifs et des moyennes de classe ; ses notes restent dans sa fiche.

## 5. Validation

Soumission, validation, publication et bulletins : [`api-grade-workflow.md`](api-grade-workflow.md). Une fois la séquence publiée, ces routes rendent les coefficients, moyennes, rangs et appréciations du bulletin, quels que soient les réglages actuels. Dans `records`, `summary.pass_threshold` est la note de passage actuelle, mais chaque note publiée est comptée avec celle de son bulletin.

## 6. Audit

`save_grades` : matière, séquence, nombre de notes créées, modifiées, effacées, refusées et en conflit. Aucune valeur : le journal ne permet donc pas de retrouver une ancienne note.

## 7. Limites

- La saisie n'est pas bloquée pour une séquence qui n'a pas commencé.
- Changer un coefficient change aussitôt les moyennes des séquences non publiées.
