# Contrat — Emploi du temps

- **Statut** : livré par le backend et les écrans (`SCRUM-48`).
- **But** : la direction place à la main les cours de chaque classe ; l'appel et le pointage des enseignants s'appuieront dessus.

## 1. Routes

| Route | Droits |
|---|---|
| `GET`, `PATCH /api/timetable/settings/` | `classrooms` niveau A |
| `GET /api/timetable/entries/` avec `classroom`, `teacher` **ou** `room` | idem |
| `POST /api/timetable/entries/` ; `PATCH`, `DELETE /api/timetable/entries/{id}/` | idem |
| `GET /api/timetable/week/` avec `classroom`, `teacher` ou `room`, et `date` (facultatif) | idem |
| `POST /api/timetable/changes/` ; `DELETE /api/timetable/changes/{id}/` | idem |
| `GET /api/timetable/mine/` avec `date` (facultatif) | enseignant, ses cours |
| `GET /api/parent/children/{id}/timetable/` avec `date` (facultatif) | parent de l'enfant |

Objet d'une autre école : `404`, ou `400` s'il est donné dans les données. Année archivée : lecture seulement, sinon `409 year_archived`.

## 2. Réglages

`{ school_days: [1..7], periods: [{ id, name, start_time, end_time, is_break }], rooms: [{ id, name, capacity, is_active, usual_classroom }] }`

- `1` est le lundi. Du lundi au vendredi au départ.
- `PATCH` reçoit seulement ce qui change : `{ school_days?, periods?, deleted_periods?: [id], rooms? }`. Une plage ou une salle sans `id` est nouvelle. Tout est enregistré, ou rien : le contrôle porte sur l'état final, on peut donc décaler toute la journée en une fois.
- Les plages sont les mêmes chaque jour et ne se chevauchent pas. Une pause ne reçoit pas de cours.
- `usual_classroom` : nom de la classe qui a le plus de cours dans la salle cette année, ou `null`.
- Une salle ne se supprime pas : elle se désactive.
- Ce qui sert encore à un cours est protégé : `day_has_lessons`, `period_has_lessons`, `room_has_lessons`. Autres refus : `period_overlap`, `period_end_before_start` (`400`), `room_name_taken` (`400`).

## 3. Semaine habituelle

Placer un cours : `{ subject, day, period, room? }`. La classe et l'enseignant viennent de la matière. `PATCH` change la matière ou la salle ; pour un autre moment, le cours se retire puis se replace.

Refus `409` : `classroom_busy`, `teacher_busy`, `room_busy`. Le message dit qui est pris et par quelle classe. La base de données refuse aussi ces doublons.

Quand une matière ou un poste change d'enseignant, ses cours suivent ; le changement est refusé si le nouvel enseignant est déjà pris. Une matière qui a des cours ne se supprime pas (`subject_has_lessons`).

Un enseignant de plusieurs écoles : chaque école ne voit que ses propres cours, donc aucun contrôle entre écoles.

## 4. Changement ponctuel

`{ entry, date, kind, reason? }` avec, selon `kind` :

| `kind` | Champs |
|---|---|
| `CANCELLED` | aucun |
| `MOVED` | `new_date`, `new_period`, `new_room` (absente : la salle habituelle) |
| `REPLACED` | `substitute` |

Il vaut pour une seule date de l'année scolaire. Un seul changement par cours et par date. Les doublons sont refusés comme au §3, en tenant compte des autres changements du jour. `DELETE` rétablit le cours prévu, si sa place est encore libre.

**Le motif n'est lu que par la direction** ; le journal d'audit ne le garde pas.

## 5. Une semaine précise

`{ monday, school_days, periods, lessons }`

Un cours : `entry`, `date`, `period`, `status`, `classroom_name`, `subject_name`, `teacher_name`, `substitute_name`, `room_name`, `other_date`, `other_time`.

`status` : `PLANNED`, `CANCELLED`, `REPLACED`, `MOVED_AWAY` (la place quittée) ou `MOVED_HERE` (la nouvelle). Pour un cours déplacé, `other_date` et `other_time` donnent l'autre place.

La direction reçoit en plus `change`, `reason` et `changed_by_name` ; l'enseignant reçoit `is_substitute`. Hors des dates de l'année scolaire, `lessons` est vide.

## 6. Espace parent selon l'offre

| | Starter | Standard et Premium |
|---|---|---|
| Emploi du temps, notes, paiements | oui | oui |
| Mots, demandes, notifications | non | oui |

`GET /api/parent/schools/` donne `can_message` pour chaque école. Écrire sans ce droit : `403 plan_feature_unavailable`. L'historique reste lisible.
