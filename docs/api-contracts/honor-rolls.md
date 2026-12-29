# Contrat — Tableaux d'honneur

- **Statut** : livré par le backend et les écrans (`SCRUM-45`).
- **But** : la direction voit, pour une classe et une période, les élèves dont la moyenne atteint la moyenne minimale, en retire un au besoin avec un motif, et imprime les documents.

## 1. Routes

| Route | Droits |
|---|---|
| `GET /api/honor-rolls/` avec `classroom` et `period` (facultatif) | `grades` niveau A |
| `POST /api/honor-rolls/apply/` avec `{ classroom, period }` | idem |
| `POST /api/honor-rolls/remove/` avec `{ classroom, period, student, reason }` | idem |
| `POST /api/honor-rolls/restore/` avec `{ classroom, period, student }` | idem |
| `POST /api/honor-rolls/print/` avec `{ classroom, period, students? }` | idem ; PDF |
| `GET`, `PATCH /api/honor-rolls/settings/` | `school_settings` niveau A |

Classe d'une autre école : `404`. Année archivée : lecture et impression seulement, sinon `409`.

## 2. Périodes

`S1` à `S6`, `T1` à `T3`, `AN`. L'école choisit chaque séquence, chaque trimestre (au départ) ou une fois par an.

Une période est complète quand **toutes** ses séquences sont publiées pour la classe ; `AN` demande les six. Sans `period`, la réponse est la dernière période complète.

## 3. La liste

- Elle est **créée toute seule** par la publication qui termine la période, avec une copie de la moyenne minimale du moment.
- Un réglage changé ensuite **ne modifie pas une liste déjà créée**. La direction peut l'appliquer elle-même avec `apply` ; les retraits restent.
- Les moyennes viennent des **bulletins publiés**, qui ne changent plus. Une moyenne de trimestre demande les deux séquences.
- Un élève compte dans la classe où il a fini la période. `rank` est son rang dans **toute** la classe : retirer un élève ne change pas le rang des autres.

`status` : `WAITING` (il manque `missing_sequences`), `NOT_CREATED` (notes publiées avant cette fonction, ou réglage changé : la direction crée la liste avec `apply`) ou `READY`.

Réponse : `classroom`, `classroom_name`, `academic_year_label`, `periods`, `period`, `period_label`, `status`, `missing_sequences`, `min_average`, `current_min_average`, `class_size`, `entries`, `removed`.

Un élève : `student`, `first_name`, `last_name`, `matricule`, `photo_url`, `average`, `rank`. Un élève retiré a en plus `reason`, `removed_at` et `removed_by_name`.

Refus `409` : `honor_roll_not_ready`, `not_on_honor_roll`, `already_removed`, `not_removed`, `empty_honor_roll`.

## 4. Réglages

`{ frequency, min_average, classrooms: [{ id, name, min_average }] }`

`frequency` : `SEQUENCE`, `TRIMESTER` ou `YEAR`. `min_average` d'une classe à `null` : celle de l'école (14 au départ). `PATCH` n'envoie que ce qui change.

## 5. Document

Une page A4 en largeur par élève, avec sa photo sauf refus d'un parent. L'école peut importer son propre document : type `honor_roll` des [modèles](document-templates.md).

## 6. Parent

Dans `GET /api/parent/children/{id}/results/`, `honor_rolls` donne les tableaux d'honneur obtenus, toutes années confondues : `period`, `period_label`, `sequence_numbers`, `academic_year`, `academic_year_label`, `classroom_name`, `average`.

**Un retrait n'y laisse aucune trace**, ni le fait ni le motif. Le parent ne télécharge pas le document : l'école le remet.
