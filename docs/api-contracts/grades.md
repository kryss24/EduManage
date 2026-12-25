# Contrat d'API — Notes et saisie par grille (`SCRUM-15`)

- **Statut** : `partiellement implémenté` par le backend (`SCRUM-16`), voir [`grades-ecarts.md`](grades-ecarts.md) et [`api-grades.md`](../api-grades.md)
- **Sprint frontend** : F3 (`SCRUM-15`)
- **Modèle Django associé** : `grades.Grade` (`docs/modele-donnees.md`)

---

## 1. Règles métier et calculs « à valider »

> [!IMPORTANT]
> Conformément à `docs/modele-donnees.md`, les règles de calcul ci-dessous sont **provisoires** et étiquetées « à valider » dans l'interface jusqu'à implémentation du moteur de calcul côté backend :
> 1. **Granularité de note (`GradeEntry`)** : 1 seule note sur `20` par triplet `(student, subject, sequence)` (nombre décimal `0 <= value <= 20`, par pas de `0.25`). Les évaluations multiples (« Exam 1, Exam 2 » des maquettes Visily) ne sont **pas** implémentées ; l'interface isole la saisie derrière le modèle `GradeEntry` pour faciliter une éventuelle extension.
> 2. **Moyenne provisoire d'une matière (grille de saisie)** : moyenne arithmétique des notes saisies dans la matière pour la séquence : `Σ(note) / nombre_notes_saisies` (arrondie à 2 décimales).
> 3. **Moyenne pondérée d'un élève** : `Σ(note × coefficient) / Σ(coefficients des matières notées)` (arrondie à 2 décimales).
> 4. **Seuil de réussite provisoire** : `10.00 / 20` (`PROVISIONAL_PASS_THRESHOLD = 10` — mention `Réussi` si `>= 10`, `Échoué` si `< 10`, **à valider**).
> 5. **Champs optionnels** : `average` et `rank` dans les réponses élève/classe peuvent être `null` ou absents tant que le backend ne les calcule pas encore ; le frontend n'affiche ces colonnes que lorsqu'elles sont renseignées.

---

## 2. Droits et isolation multi-tenant

- Fonctionnalité `FEATURE_MATRIX` : `grades`
  - `SUPER_ADMIN` (`A`), `SCHOOL_ADMIN` (`A`) : lecture et écriture de toutes les matières/classes de l'école cible (`X-School-Id` pour `SUPER_ADMIN`).
  - `TEACHER` (`E`) :
    - Peut lire et écrire **uniquement** les grilles de saisie des **matières dont il est titulaire** (`subject.teacher.user === request.user`).
    - Une tentative de lecture ou d'écriture d'une grille pour une matière d'un autre enseignant renvoie **`403 Forbidden`**.
    - Sur la consultation des notes enregistrées (`/api/grades/records/`), un enseignant ne voit que les notes des classes auxquelles il est affecté (et par défaut ses matières).
  - `PARENT`, `CASHIER` : **`403 Forbidden`** sur `/api/grades/*`.
- Isolation multi-tenant : toute classe, matière, séquence ou élève d'une autre école renvoie **`404 Not Found`**.

---

## 3. Schémas et statuts

- **Statut de saisie (`entry_status`)** :
  - `"NOT_STARTED"` (`non commencée`) : 0 élève noté
  - `"PARTIAL"` (`partielle`) : entre 1 et `total_students - 1` élèves notés
  - `"COMPLETE"` (`complète`) : tous les élèves inscrits (`total_students > 0`) sont notés
- **Statut de workflow (`workflow_status`, préparé pour F4)** :
  - `"OPEN"` (modifiable), `"SUBMITTED"`, `"VALIDATED"`, `"PUBLISHED"` (verrouillés en `409` à l'écriture en F4).

---

## 4. Endpoints

### 4.1 `GET /api/grades/subject-statuses/`
Liste l'avancement de saisie des matières d'une classe pour une séquence (alimente les cartes de matières de l'espace enseignant).
- **Query params** :
  - `classroom` (UUID, optionnel — filtre sur une classe)
  - `sequence` (UUID, optionnel — séquence ciblée ; par défaut la séquence en cours)
- **Réponse `200 OK`** :
```json
{
  "sequence": {
    "id": "33333333-0000-4000-8000-000000000003",
    "number": 3,
    "trimester": 2
  },
  "results": [
    {
      "subject": "bbbbbbbb-0000-4000-8000-000000000001",
      "subject_name": "Mathématiques",
      "classroom": "55555555-0000-4000-8000-000000000001",
      "classroom_name": "CP1",
      "coefficient": 3,
      "teacher": "99999999-0000-4000-8000-000000000001",
      "teacher_name": "Marie Mballa",
      "teacher_section": "FR",
      "graded_count": 12,
      "total_students": 15,
      "entry_status": "PARTIAL",
      "class_average": 13.45,
      "workflow_status": "OPEN",
      "can_edit": true
    }
  ]
}
```

### 4.2 `GET /api/grades/grid/`
Charge la grille de saisie d'une matière pour une séquence.
- **Query params obligatoires** : `subject` (UUID), `sequence` (UUID).
- **Erreurs** :
  - `400` si `subject` ou `sequence` manquant ou si la séquence n'appartient pas à l'année scolaire de la classe de la matière.
  - `403` si l'utilisateur est `TEACHER` et n'est pas titulaire de `subject`.
  - `404` si `subject` ou `sequence` n'appartient pas à l'école.
- **Réponse `200 OK`** :
```json
{
  "subject": {
    "id": "bbbbbbbb-0000-4000-8000-000000000001",
    "name": "Mathématiques",
    "coefficient": 3,
    "classroom": "55555555-0000-4000-8000-000000000001",
    "classroom_name": "CP1",
    "teacher": "99999999-0000-4000-8000-000000000001",
    "teacher_name": "Marie Mballa",
    "teacher_section": "FR"
  },
  "sequence": {
    "id": "33333333-0000-4000-8000-000000000003",
    "number": 3,
    "trimester": 2,
    "academic_year": "22222222-0000-4000-8000-000000000001",
    "academic_year_label": "2025-2026"
  },
  "is_year_archived": false,
  "can_edit": true,
  "workflow_status": "OPEN",
  "graded_count": 15,
  "total_students": 15,
  "entry_status": "COMPLETE",
  "class_average": 13.8,
  "average_is_provisional": true,
  "rows": [
    {
      "student": "88888888-0000-4000-8000-000000000001",
      "matricule": "DEMO-A-0001",
      "first_name": "Jean",
      "last_name": "Ewane",
      "value": 14.5,
      "updated_at": "2025-11-12T10:15:00Z"
    }
  ]
}
```

### 4.3 `PUT /api/grades/grid/`
Enregistre ou met à jour en masse les notes d'une grille. **Idempotent** : accepte l'en-tête `Idempotency-Key` et rejoue sans effet de bord ; valide chaque ligne individuellement sans bloquer les autres lignes valides.
- **En-tête optionnel (recommandé)** : `Idempotency-Key: <uuid>`
- **Corps** :
```json
{
  "subject": "bbbbbbbb-0000-4000-8000-000000000001",
  "sequence": "33333333-0000-4000-8000-000000000003",
  "grades": [
    { "student": "88888888-0000-4000-8000-000000000001", "value": 14.5 },
    { "student": "88888888-0000-4000-8000-000000000002", "value": null },
    { "student": "88888888-0000-4000-8000-000000000003", "value": 24 }
  ]
}
```
- **Validations par ligne** :
  - `value === null` : supprime la note existante si présente.
  - `value` numérique : doit être compris entre `0` et `20` inclus, et multiple de `0.25`.
  - L'élève doit être inscrit dans la classe de la matière pour l'année de la séquence.
- **Conflits globaux (`409 Conflict`)** :
  - `year_archived` si l'année est archivée.
  - `sequence_locked` si la séquence est `VALIDATED` ou `PUBLISHED` (en F4+).
- **Réponse `200 OK`** :
```json
{
  "subject": "bbbbbbbb-0000-4000-8000-000000000001",
  "sequence": "33333333-0000-4000-8000-000000000003",
  "saved_count": 2,
  "error_count": 1,
  "graded_count": 14,
  "total_students": 15,
  "entry_status": "PARTIAL",
  "class_average": 13.75,
  "average_is_provisional": true,
  "results": [
    {
      "student": "88888888-0000-4000-8000-000000000001",
      "status": "saved",
      "value": 14.5
    },
    {
      "student": "88888888-0000-4000-8000-000000000002",
      "status": "saved",
      "value": null
    },
    {
      "student": "88888888-0000-4000-8000-000000000003",
      "status": "error",
      "value": 24,
      "error": "La note doit être comprise entre 0 et 20 (pas de 0,25)."
    }
  ]
}
```

### 4.4 `GET /api/grades/records/`
Consultation paginée des notes enregistrées (écran « Notes enregistrées », p.40).
- **Query params (liste blanche)** :
  - `page`, `page_size`
  - `classroom` (UUID), `subject` (UUID), `sequence` (UUID), `student` (UUID)
  - `search` (nom/prénom/matricule élève ou nom matière)
  - `ordering` : `student__last_name` | `-student__last_name` | `value` | `-value` | `subject__name`
- **Réponse `200 OK`** : `PaginatedResponse<GradeRecordDTO>` + agrégat de synthèse `{ summary: { average: number | null, average_is_provisional: true, pass_threshold: 10, pass_count: number, fail_count: number } }`.

### 4.5 `GET /api/students/{id}/grades/`
Notes d'un élève et courbe d'évolution sur l'année (fiche élève, p.9).
- **Query params** : `academic_year` (UUID, optionnel), `sequence` (UUID, optionnel), `subject` (UUID, optionnel).
- **Réponse `200 OK`** :
```json
{
  "student": "88888888-0000-4000-8000-000000000001",
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "academic_year_label": "2025-2026",
  "average": 14.25,
  "average_is_provisional": true,
  "pass_threshold": 10,
  "pass_status": "PASS",
  "grades": [
    {
      "id": "g0000000-0000-4000-8000-000000000001",
      "subject": "bbbbbbbb-0000-4000-8000-000000000001",
      "subject_name": "Mathématiques",
      "coefficient": 3,
      "sequence": "33333333-0000-4000-8000-000000000001",
      "sequence_number": 1,
      "value": 14.5,
      "updated_at": "2025-10-20T12:00:00Z"
    }
  ],
  "evolution": [
    { "sequence_id": "33333333-0000-4000-8000-000000000001", "sequence_number": 1, "label": "Séq. 1", "average": 13.9 },
    { "sequence_id": "33333333-0000-4000-8000-000000000002", "sequence_number": 2, "label": "Séq. 2", "average": 14.6 }
  ]
}
```

### 4.6 `GET /api/classrooms/{id}/grades-summary/`
Synthèse des élèves et évolution de la moyenne de classe (fiche classe, p.17).
- **Query params** : `sequence` (UUID, optionnel — par défaut la séquence en cours).
- **Réponse `200 OK`** :
```json
{
  "classroom": "55555555-0000-4000-8000-000000000001",
  "sequence": "33333333-0000-4000-8000-000000000002",
  "average_is_provisional": true,
  "students": [
    {
      "student_id": "88888888-0000-4000-8000-000000000001",
      "matricule": "DEMO-A-0001",
      "first_name": "Jean",
      "last_name": "Ewane",
      "average": 14.85,
      "rank": 1,
      "graded_subjects_count": 10,
      "total_subjects_count": 10
    }
  ],
  "evolution": [
    { "sequence_id": "33333333-0000-4000-8000-000000000001", "sequence_number": 1, "label": "Séq. 1", "average": 12.8 },
    { "sequence_id": "33333333-0000-4000-8000-000000000002", "sequence_number": 2, "label": "Séq. 2", "average": 13.4 }
  ]
}
```
> Les propriétés `average` et `rank` dans `students` sont **optionnelles** : si elles valent `null` ou sont absentes, le frontend ne les affiche pas tant que le backend ne les calcule pas.
