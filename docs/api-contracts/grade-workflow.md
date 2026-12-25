# Contrats d'API — Workflow de validation des notes et classements (`SCRUM-18`)

- **Statut** : `implémenté` par le backend (`SCRUM-19`), voir [`grade-workflow-ecarts.md`](grade-workflow-ecarts.md) et [`api-grade-workflow.md`](../api-grade-workflow.md)
- **Sprint frontend** : F4 (`SCRUM-18`)
- **Modèles Django associés** : `grades.Grade`, `grades.GradeWorkflow` (à créer), `grades.GradeWorkflowEvent` (à créer) (`docs/modele-donnees.md`)

---

## 1. Règles métier et points « à valider »

> [!IMPORTANT]
> Les points suivants devront être validés avant implémentation définitive :
> 1. **Irréversibilité de la publication (`PUBLISHED`)** (**à valider**) : une fois qu'un `(classroom, sequence)` passe à `PUBLISHED`, il est **irréversible** côté API standard (`return` et modification de grille renvoient `409 publication_irreversible` / `sequence_locked`). Toute correction exceptionnelle nécessiterait une procédure manuelle signée par le directeur.
> 2. **Granularité de soumission** : le workflow s'applique au couple **`(classroom, sequence)`** (toutes les matières configurées pour la classe). La soumission est refusée en `409 incomplete_grades` tant qu'il manque au moins une note sur une matière de la classe pour la séquence.
> 3. **Seuils des appréciations provisoires** (**à valider** avec l'équipe pédagogique) :
>    - `>= 16` → `"Excellent"`
>    - `>= 14` → `"Très bien"`
>    - `>= 12` → `"Bien"`
>    - `>= 10` → `"Assez bien"`
>    - `>= 8` → `"Passable"`
>    - `< 8` → `"Insuffisant"`
> 4. **Rangs ex æquo** (**à valider**) : classement standard dense/compétitif (`1, 1, 3...`) sur la moyenne pondérée décroissante.

---

## 2. Machine à états et transitions

États d'un couple `(classroom, sequence)` :
- `"OPEN"` (« Ouverte ») : saisie autorisée dans `/api/grades/grid/`.
- `"SUBMITTED"` (« Soumise ») : soumise pour revue administrateur ; grille verrouillée (`can_edit: false`, `409 sequence_locked`).
- `"VALIDATED"` (« Validée ») : validée par l'administrateur, prête pour publication ; moyennes/rangs/appréciations figés pour revue.
- `"PUBLISHED"` (« Publiée ») : **état terminal irréversible** ; moyennes, rangs et appréciations officiels activés.

Transitions autorisées :
1. `OPEN → SUBMITTED` via `POST /api/grades/workflow/submit/` (`TEACHER` affecté à la classe ou `SCHOOL_ADMIN` / `SUPER_ADMIN`).
2. `SUBMITTED → VALIDATED` via `POST /api/grades/workflow/validate/` (`SCHOOL_ADMIN` / `SUPER_ADMIN` uniquement).
3. `SUBMITTED → OPEN` ou `VALIDATED → OPEN` via `POST /api/grades/workflow/return/` avec commentaire obligatoire (`SCHOOL_ADMIN` / `SUPER_ADMIN` uniquement).
4. `VALIDATED → PUBLISHED` via `POST /api/grades/workflow/publish/` avec `confirm_irreversible: true` (`SCHOOL_ADMIN` / `SUPER_ADMIN` uniquement).
5. Toute autre transition renvoie **`409 Conflict`** (`code: "invalid_workflow_transition"` ou `"publication_irreversible"`).

---

## 3. Droits et isolation multi-tenant

- Fonctionnalité `FEATURE_MATRIX` : `grades`
  - `SUPER_ADMIN` (`A`, `X-School-Id` requis), `SCHOOL_ADMIN` (`A`) : consultation globale du workflow, soumission, revue, validation, renvoi et publication.
  - `TEACHER` (`E`) :
    - Peut consulter l'état du workflow et **soumettre** (`POST /api/grades/workflow/submit/`) uniquement pour les classes auxquelles il est affecté (`403` sur une classe non assignée).
    - **`403 Forbidden`** sur `validate`, `return`, `publish`.
  - `CASHIER` (`-`), `PARENT` (`-` sur `grades`) : **`403 Forbidden`** sur tout `/api/grades/workflow/*`.
- Isolation multi-tenant : toute classe ou séquence d'une autre école renvoie **`404 Not Found`**.

---

## 4. Endpoints

### 4.1 `GET /api/grades/workflow/`
Liste des états de validation `(classroom, sequence)`.
- **Query params** :
  - `classroom` (UUID, optionnel)
  - `sequence` (UUID, optionnel — par défaut la séquence sélectionnée/courante)
  - `status` (`OPEN` | `SUBMITTED` | `VALIDATED` | `PUBLISHED`, optionnel)
- **Réponse `200 OK`** :
```json
{
  "results": [
    {
      "classroom": "55555555-0000-4000-8000-000000000001",
      "classroom_name": "CP1",
      "level_name": "CP1",
      "sequence": "33333333-0000-4000-8000-000000000001",
      "sequence_number": 1,
      "trimester": 1,
      "academic_year": "22222222-0000-4000-8000-000000000001",
      "academic_year_label": "2025-2026",
      "is_year_archived": false,
      "workflow_status": "SUBMITTED",
      "total_subjects": 10,
      "completed_subjects": 10,
      "entered_grades": 150,
      "total_expected_grades": 150,
      "missing_grades": 0,
      "last_return_comment": null,
      "submitted_by_name": "Marie Mballa",
      "submitted_at": "2026-01-22T14:00:00Z",
      "validated_by_name": null,
      "validated_at": null,
      "published_by_name": null,
      "published_at": null
    }
  ]
}
```

### 4.2 `GET /api/grades/workflow/detail/`
Vue de revue détaillée en lecture seule d'un couple `(classroom, sequence)`.
- **Query params obligatoires** : `classroom` (UUID), `sequence` (UUID).
- **Réponse `200 OK`** :
  - `summary`: objet item du workflow ci-dessus
  - `subjects`: état par matière (`subject`, `subject_name`, `coefficient`, `teacher_name`, `graded_count`, `total_students`, `entry_status`, `class_average`)
  - `students`: classement calculé (`student_id`, `matricule`, `first_name`, `last_name`, `average`, `rank`, `appreciation`, `graded_subjects_count`, `total_subjects_count`)
  - `history`: journal chronologique (`id`, `action`: `"SUBMITTED" | "VALIDATED" | "RETURNED" | "PUBLISHED"`, `from_status`, `to_status`, `actor_name`, `comment`, `created_at`)

### 4.3 `POST /api/grades/workflow/submit/`
Soumet la classe et la séquence pour validation.
- **Corps** : `{ "classroom": "<uuid>", "sequence": "<uuid>" }`
- **Refus `409 Conflict` (`code: "incomplete_grades"`)** si des notes manquent :
```json
{
  "detail": "Toutes les notes doivent être saisies avant la soumission pour validation.",
  "code": "incomplete_grades",
  "missing_items": [
    {
      "subject": "bbbbbbbb-0000-4000-8000-000000000001",
      "subject_name": "Mathématiques",
      "teacher_name": "Marie Mballa",
      "missing_count": 2,
      "total_students": 15,
      "missing_students": [
        { "student_id": "...", "matricule": "DEMO-A-0009", "full_name": "Tchoupo Paul" }
      ]
    }
  ]
}
```
- **Réponse `200 OK`** : `GradeWorkflowDetailDTO` mis à jour (`workflow_status: "SUBMITTED"`).

### 4.4 `POST /api/grades/workflow/validate/`
Valide une séquence soumise (`SCHOOL_ADMIN`, `SUPER_ADMIN` uniquement ; `TEACHER`/`CASHIER` → `403`).
- **Corps** : `{ "classroom": "<uuid>", "sequence": "<uuid>" }`
- **Réponse `200 OK`** : `GradeWorkflowDetailDTO` (`workflow_status: "VALIDATED"`).

### 4.5 `POST /api/grades/workflow/return/`
Renvoie une séquence `SUBMITTED` ou `VALIDATED` en `OPEN` avec motif obligatoire (`SCHOOL_ADMIN`, `SUPER_ADMIN` uniquement).
- **Corps** : `{ "classroom": "<uuid>", "sequence": "<uuid>", "comment": "Vérifier les notes de Français" }`
- **Validation (`400 Bad Request`)** : `comment` obligatoire (≥ 3 caractères).
- **Conflit (`409 Conflict`)** : `publication_irreversible` si `workflow_status === "PUBLISHED"`.
- **Réponse `200 OK`** : `GradeWorkflowDetailDTO` (`workflow_status: "OPEN"`).

### 4.6 `POST /api/grades/workflow/publish/`
Publie définitivement la séquence validée (`SCHOOL_ADMIN`, `SUPER_ADMIN` uniquement).
- **Corps** : `{ "classroom": "<uuid>", "sequence": "<uuid>", "confirm_irreversible": true }`
- **Validation (`400 Bad Request`)** : `confirm_irreversible` doit valoir `true`.
- **Conflit (`409 Conflict`)** : `invalid_workflow_transition` si statut `!== "VALIDATED"`.
- **Réponse `200 OK`** : `GradeWorkflowDetailDTO` (`workflow_status: "PUBLISHED"`).

---

## 5. Complément sur `GET /api/classrooms/{id}/grades-summary/` (`grades.md`)

Lorsque des notes et/ou calculs sont disponibles pour `(classroom, sequence)`, la réponse de `GET /api/classrooms/{id}/grades-summary/` complète chaque élève dans `students[]` avec :
- `average`: nombre sur 20 (`number | null`)
- `rank`: rang dans la classe (`number | null`)
- `appreciation`: appréciation calculée (`string | null`)
- Et à la racine : `workflow_status?: GradeWorkflowStatus`

Tant que `average`, `rank` ou `appreciation` sont `null`/absents, le frontend masque la colonne correspondante dans le détail de classe (p.17) et dans « Mes classes » (p.36).
