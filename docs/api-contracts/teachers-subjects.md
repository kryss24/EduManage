# Contrat d'API — Enseignants, affectations et matières (`SCRUM-12`)

- **Statut** : livré par le backend (`SCRUM-13`), voir [`docs/api-teachers-subjects.md`](../api-teachers-subjects.md) et [`teachers-subjects-ecarts.md`](teachers-subjects-ecarts.md)
- **Sprint frontend** : F2 (`SCRUM-12`)
- **Modèles Django associés** : `Teacher`, `ClassroomTeacher`, `Subject` (`docs/modele-donnees.md`)

---

## 1. Droits et confidentialité

### 1.1 Enseignants (`/api/teachers/`)
- Fonctionnalité : `teachers`
  - `SUPER_ADMIN` (`A`), `SCHOOL_ADMIN` (`A`) : lecture et écriture complètes sur l'école cible.
  - `TEACHER` (`L`) : lecture seule de la liste et des fiches de son école, **sans champ salaire**.
  - `PARENT` (`-`), `CASHIER` (`-`) : `403`.
- **Contrat** (`SCRUM-50`) : `contract_type` et `hourly_rate` suivent la même règle que `monthly_salary` ci-dessous ([détail](check-ins.md#7-contrat-de-lenseignant)).
- **Règle stricte de confidentialité sur `monthly_salary`** :
  - `monthly_salary` (entier en FCFA ou `null`) est inclus dans les sérialiseurs **uniquement** si l'utilisateur a le rôle `SCHOOL_ADMIN`, `CASHIER` ou `SUPER_ADMIN`.
  - Pour `TEACHER` (et tout autre rôle), la clé `monthly_salary` est **strictement omise** de la réponse JSON (jamais `null`, absente de l'objet).
  - En écriture, seul `SCHOOL_ADMIN` ou `SUPER_ADMIN` peut définir/modifier `monthly_salary` (entier `>= 0`).
- **Modèle sans date de naissance** : `Teacher` ne comporte **pas** de date de naissance (ne jamais l'exiger ni l'afficher).

### 1.2 Affectations (`/api/classrooms/{id}/teachers/`) et Matières (`/api/subjects/`)
- Fonctionnalité : `classrooms`
  - Lecture (`GET`) : niveau `L` (`SUPER_ADMIN`, `SCHOOL_ADMIN`, et `TEACHER` uniquement pour **ses classes affectées**).
  - Écriture (`POST`, `PATCH`, `DELETE`, `bulk`) : niveau `A` (`SUPER_ADMIN`, `SCHOOL_ADMIN` uniquement ; `403` pour `TEACHER`).
- Isolation multi-tenant : toute ressource d'une autre école renvoie **`404`**.

---

## 2. Enseignants (`/api/teachers/`)

### 2.1 Schéma `TeacherDTO`
```json
{
  "id": "99999999-0000-4000-8000-000000000001",
  "school": "11111111-1111-4111-8111-111111111101",
  "user": "10000000-0000-4000-8000-000000000003",
  "first_name": "Marie",
  "last_name": "Mballa",
  "email": "enseignant.cp1.fr@ecole-demo-a.test",
  "phone": "+237 670000003",
  "language_section": "FR",
  "is_active": true,
  "monthly_salary": 150000,
  "assignments": [
    {
      "id": "aaaaaaaa-0000-4000-8000-000000000001",
      "classroom": "55555555-0000-4000-8000-000000000001",
      "classroom_name": "CP1",
      "academic_year": "22222222-0000-4000-8000-000000000001",
      "academic_year_label": "2025-2026",
      "section": "FR"
    }
  ],
  "subjects_count": 5,
  "created_at": "2025-08-15T09:00:00Z",
  "updated_at": "2025-08-15T09:00:00Z"
}
```
> Pour un utilisateur `TEACHER`, la clé `monthly_salary` est absente de l'objet ci-dessus.

### 2.2 Endpoints

#### `GET /api/teachers/`
- **Query params (liste blanche)** :
  - `page`, `page_size`
  - `classroom` : UUID d'une classe (enseignants affectés à cette classe)
  - `language_section` : `"FR" | "EN"`
  - `is_active` : `true | false`
  - `search` : recherche sur `first_name`, `last_name`, `email`, `phone`
  - `ordering` : `last_name` | `-last_name` | `first_name` | `-first_name` | `language_section` | `-language_section` (défaut `last_name`)
- **Réponse `200 OK`** : `PaginatedResponse<TeacherDTO>`

#### `POST /api/teachers/`
- **Corps** :
```json
{
  "first_name": "Luc",
  "last_name": "Ewane",
  "email": "luc.ewane@ecole-demo-a.test",
  "phone": "+237 677445566",
  "language_section": "EN",
  "monthly_salary": 145000,
  "classroom_ids": ["55555555-0000-4000-8000-000000000002"],
  "is_active": true
}
```
- **Règles métier** :
  - Si `classroom_ids` est fourni, crée atomiquement les `ClassroomTeacher` avec `section = language_section`. Si l'une des classes a déjà un enseignant pour cette section (`FR` ou `EN`), l'opération entière est annulée (`409`, `code: "section_already_assigned"`).
  - `email` stocké/associé au compte utilisateur `TEACHER` si créé/lié (ou attribut sur `Teacher` selon décision backend). Unicité par école/utilisateur.
  - `monthly_salary` optionnel, entier ≥ 0.
- **Réponse `201 Created`** : `TeacherDTO`

#### `GET /api/teachers/{id}/`
- **Réponse `200 OK`** : `TeacherDTO & { subjects: SubjectDTO[] }`

#### `PATCH /api/teachers/{id}/`
- **Corps** (partiel) : `first_name?`, `last_name?`, `email?`, `phone?`, `language_section?`, `monthly_salary?`, `is_active?`, `classroom_ids?`
- **Règles** :
  - Changer `language_section` alors que l'enseignant est déjà affecté à une classe ou porte des matières est refusé en `409` (`code: "teacher_has_assignments"`).
  - Si `classroom_ids` est fourni, synchronise atomiquement les affectations de l'année active ; l'ajout sur une classe dont le poste `FR`/`EN` est déjà occupé renvoie `409` (`code: "section_already_assigned"`), et le retrait d'une classe où l'enseignant porte encore des matières renvoie `409` (`code: "teacher_has_subjects_in_classroom"`).
- **Réponse `200 OK`** : `TeacherDTO`

#### `DELETE /api/teachers/{id}/`
- **Réponse `204 No Content`**, ou `409 Conflict` (`code: "teacher_has_dependencies"`) si l'enseignant a des affectations, matières ou notes saisies.

---

## 3. Affectations Classe ↔ Enseignant (`/api/classrooms/{classroom_id}/teachers/`)

Chaque classe primaire est bilingue et accueille **au maximum 1 enseignant `FR` et 1 enseignant `EN`**.

### 3.1 `GET /api/classrooms/{classroom_id}/teachers/`
- **Réponse `200 OK`** :
```json
{
  "classroom": "55555555-0000-4000-8000-000000000001",
  "fr_teacher": {
    "assignment_id": "aaaaaaaa-0000-4000-8000-000000000001",
    "teacher_id": "99999999-0000-4000-8000-000000000001",
    "first_name": "Marie",
    "last_name": "Mballa",
    "email": "enseignant.cp1.fr@ecole-demo-a.test",
    "phone": "+237 670000003",
    "section": "FR"
  },
  "en_teacher": {
    "assignment_id": "aaaaaaaa-0000-4000-8000-000000000002",
    "teacher_id": "99999999-0000-4000-8000-000000000002",
    "first_name": "Boris",
    "last_name": "Kamga",
    "email": "enseignant.cp1.en@ecole-demo-a.test",
    "phone": "+237 670000013",
    "section": "EN"
  },
  "is_complete": true
}
```
- `is_complete` vaut `true` si et seulement si `fr_teacher !== null && en_teacher !== null`.

### 3.2 `POST /api/classrooms/{classroom_id}/teachers/`
- **Corps** : `{ "teacher": "<teacher_uuid>" }` (la section est déduite de `teacher.language_section` ; si `section` est également envoyé et diffère, erreur `400`).
- **Erreurs** :
  - `409 Conflict` (`code: "section_already_assigned"`) : un enseignant de cette section (`FR` ou `EN`) est déjà affecté à cette classe.
  - `409 Conflict` (`code: "year_archived"`) : la classe appartient à une année archivée.
- **Réponse `201 Created`** : affectation créée (`{ assignment_id, teacher_id, first_name, last_name, email, phone, section }`).

### 3.3 `DELETE /api/classrooms/{classroom_id}/teachers/{assignment_id}/`
- **Erreurs** :
  - `409 Conflict` (`code: "teacher_has_subjects_in_classroom"`) si cet enseignant est titulaire de matières dans cette classe.
  - `409 Conflict` (`code: "year_archived"`) si l'année est archivée.
- **Réponse `204 No Content`**

---

## 4. Matières (`/api/subjects/`)

### 4.1 Schéma `SubjectDTO`
```json
{
  "id": "bbbbbbbb-0000-4000-8000-000000000001",
  "school": "11111111-1111-4111-8111-111111111101",
  "classroom": "55555555-0000-4000-8000-000000000001",
  "classroom_name": "CP1",
  "teacher": "99999999-0000-4000-8000-000000000001",
  "teacher_name": "Marie Mballa",
  "teacher_section": "FR",
  "name": "Mathématiques",
  "coefficient": 3,
  "created_at": "2025-08-15T09:00:00Z",
  "updated_at": "2025-08-15T09:00:00Z"
}
```

### 4.2 Endpoints

#### `GET /api/subjects/`
- **Query params (liste blanche)** :
  - `page`, `page_size`
  - `classroom` : UUID d'une classe
  - `academic_year` : UUID d'une année scolaire
  - `teacher` : UUID d'un enseignant
  - `search` : recherche sur `name`
  - `ordering` : `name` | `-name` | `coefficient` | `-coefficient` (défaut `name`)
- **Réponse `200 OK`** : `PaginatedResponse<SubjectDTO>`

#### `POST /api/subjects/`
- **Corps** :
```json
{
  "classroom": "55555555-0000-4000-8000-000000000001",
  "teacher": "99999999-0000-4000-8000-000000000001",
  "name": "Mathématiques",
  "coefficient": 3
}
```
- **Validations** :
  - `name` obligatoire, max 100 caractères, unique dans la classe (insensible à la casse → `400` sur `name` ou `409` `subject_already_exists`).
  - `coefficient` entier **≥ 1** (`400` sur `coefficient` sinon).
  - `teacher` doit être **affecté à `classroom` via `ClassroomTeacher`** (`400` sur `teacher` : `"L'enseignant doit être affecté à cette classe."`).
  - `409` (`year_archived`) si la classe appartient à une année archivée.
- **Réponse `201 Created`** : `SubjectDTO`

#### `POST /api/subjects/bulk/` (ajout groupé par cases à cocher)
- **Corps** :
```json
{
  "classroom": "55555555-0000-4000-8000-000000000001",
  "items": [
    { "name": "Mathématiques", "coefficient": 3, "teacher": "99999999-0000-4000-8000-000000000001" },
    { "name": "English", "coefficient": 3, "teacher": "99999999-0000-4000-8000-000000000002" }
  ]
}
```
- **Comportement** : validation et insertion **atomiques** de toutes les matières de la sélection (`items.length >= 1`). En cas de doublon déjà présent dans la classe ou d'enseignant non affecté à la classe, renvoie `400` ou `409` avec le détail de l'élément fautif.
- **Réponse `201 Created`** : `{ "created": SubjectDTO[], "count": number }`

#### `PATCH /api/subjects/{id}/`
- **Corps** (partiel) : `name?`, `coefficient?`, `teacher?` (permet notamment la modification en place du `coefficient`).
- Mêmes validations (`coefficient >= 1`, `teacher` affecté à la classe, unicité `name` dans la classe, année non archivée).
- **Réponse `200 OK`** : `SubjectDTO`

#### `DELETE /api/subjects/{id}/`
- **Réponse `204 No Content`**
- **Erreurs `409 Conflict`** :
  - `code: "subject_has_grades"` si des notes existent pour cette matière.
  - `code: "year_archived"` si l'année de la classe est archivée.

---

## 5. Points à faire valider par le backend
1. Sur `Teacher`, `email` n'est pas une colonne du modèle `Teacher` actuel (il provient de `Teacher.user.email`). Confirmer si la création d'un `Teacher` crée automatiquement son compte `User` (avec envoi d'invitation) ou si `Teacher` porte un `email` optionnel avant liaison à un `User`.
2. Catalogue standard des matières proposées en ajout groupé (`FRENCH_SUBJECTS` / `ENGLISH_SUBJECTS` issus de `seed_demo_data.py` : Mathématiques, Français, Sciences, Histoire-Géographie, Éducation civique, English, Reading, Writing, Grammar, Phonics) : vérifier si un endpoint `/api/subjects/catalog/` est souhaité ultérieurement.
3. Confirmer la règle `teacher_has_subjects_in_classroom` lors du retrait d'une affectation classe/enseignant.
