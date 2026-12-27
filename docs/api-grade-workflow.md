# API — Validation des notes et bulletins (SCRUM-19)

Contrat d'origine : [`api-contracts/grade-workflow.md`](api-contracts/grade-workflow.md) ; différences : [`grade-workflow-ecarts.md`](api-contracts/grade-workflow-ecarts.md). Saisie des notes : [`api-grades.md`](api-grades.md).

Une **classe** et une **séquence** avancent ensemble, toutes matières réunies.

## 1. États

| État | Notes modifiables | Suite possible |
|---|---|---|
| `OPEN` | Oui | Soumettre → `SUBMITTED` |
| `SUBMITTED` | Non | Valider → `VALIDATED`, ou renvoyer → `OPEN` |
| `VALIDATED` | Non | Publier → `PUBLISHED`, ou renvoyer → `OPEN` |
| `PUBLISHED` | Jamais | Aucune |

Hors de `OPEN`, personne ne modifie une note, pas même la direction : elle renvoie d'abord la séquence.

## 2. Droits

| Rôle | Accès |
|---|---|
| `SCHOOL_ADMIN`, `SUPER_ADMIN` (avec `X-School-Id`) | Tout |
| `TEACHER` | Consulte ses classes et leurs bulletins ; soumet une classe où il a au moins une matière |
| `PARENT`, `CASHIER` | Aucun (`403`). Les parents lisent leurs résultats par [`/api/parent/`](api-parent.md) |

Une classe hors de portée renvoie `404`.

## 3. Routes

| Méthode et route | Effet |
|---|---|
| `GET /api/grades/workflow/` | État des classes. Filtres `classroom`, `sequence`, `status`. Sans `sequence` : celle du moment ; `all_sequences=true` : toute l'année |
| `GET /api/grades/workflow/detail/?classroom=&sequence=` | Matières, classement et historique. `own_grades` : la personne enseigne dans cette classe, cette matière ; dans l'historique, elle y enseignait au moment de valider |
| `POST /api/grades/workflow/submit/` | Soumet. Corps : `classroom`, `sequence` |
| `POST /api/grades/workflow/validate/` | Valide. Même corps |
| `POST /api/grades/workflow/return/` | Renvoie. En plus : `comment`, 3 à 500 caractères |
| `POST /api/grades/workflow/publish/` | Publie. En plus : `confirm_irreversible: true` |
| `GET /api/report-cards/` | Bulletins publiés. Filtres `academic_year`, `classroom`, `sequence`, `student` ; `search` ; `ordering` : `rank`, `average`, `student__last_name`, `sequence__number` |
| `GET /api/report-cards/{id}/` | Un bulletin, matière par matière |

Chaque action renvoie le détail à jour. Pour les séquences à valider de toute l'année : `?all_sequences=true&status=SUBMITTED`.

## 4. Refus

| Code | `code` | Cas |
|---|---|---|
| 400 | — | Champ invalide, motif absent, publication non confirmée, séquence d'une autre année |
| 409 | `incomplete_grades` | Il manque des notes ; `missing_items` les liste par matière et par élève |
| 409 | `invalid_workflow_transition` | Étape impossible dans l'état actuel |
| 409 | `publication_irreversible` | Renvoyer ou publier une séquence déjà publiée |
| 409 | `year_archived` | Année archivée |

Les notes sont recontrôlées à la validation et à la publication : si un élève ou une matière s'est ajouté entre-temps, la direction renvoie la séquence pour la compléter.

## 5. Rang et appréciation

- Le rang suit la moyenne de l'élève, arrondie à deux décimales, dans sa classe. Ex æquo : 1, 2, 2, 4. Sans moyenne, pas de rang.
- L'appréciation vient du barème de l'école (`appreciation_bands`).
- Avant la publication, tout est recalculé à chaque lecture. C'est un aperçu : `average_is_provisional` vaut `true`.

## 6. Publication

En une seule transaction : un `ReportCard` par élève, une ligne par matière, puis le changement d'état. En cas de panne, rien n'est publié.

Le bulletin **copie** la moyenne, le rang, l'effectif, la moyenne de la classe, l'appréciation, la note de passage et, par matière, le nom, l'enseignant, le coefficient, la note et la moyenne. Les écrans de notes relisent ces valeurs : changer ensuite un coefficient, le barème, la note de passage ou l'effectif **ne modifie aucun résultat publié**.

Restent actuels : le nom de l'élève et celui de la classe, pour qu'une faute d'orthographe puisse être corrigée.

Un élève arrivé après la publication n'a pas de bulletin pour cette séquence.

## 7. Signaux

`grades_submitted` et `grades_published` (`apps/grades/signals.py`), avec `classroom_sequence`, émis après l'enregistrement. `grades_published` crée une [notification](api-parent.md#3-notifications) aux parents ; rien n'écoute `grades_submitted`.

## 8. Audit

`submit_grades`, `validate_grades`, `return_grades`, `publish_grades` : classe, séquence, état avant et après, nombre de bulletins. `validate_grades` porte aussi `own_grades` : la direction validait ses propres notes. Le motif d'un renvoi reste dans l'historique, pas dans le journal.

## 9. À valider par l'école

1. **Retirer une publication** : le cahier des charges le prévoit avec l'accord explicite du directeur. Ce n'est pas possible ici. L'état et l'historique le permettraient ; il faudrait décider du sort des bulletins déjà remis (les garder comme version annulée, par exemple).
2. **Ex æquo** : 1, 2, 2, 4, et non 1, 2, 2, 3.
3. **Élève absent** : il lui faut une note dans chaque matière, sinon la classe ne peut pas être soumise. Faut-il pouvoir marquer « absent » ou « dispensé » ?
4. **Coefficient modifié entre la validation et la publication** : c'est le nouveau qui est publié.
