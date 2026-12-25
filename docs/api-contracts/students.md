# Contrat d'API — Élèves, inscriptions et tuteurs (`SCRUM-12`)

- **Statut** : livré par le backend, voir [`docs/api-students.md`](../api-students.md) et [`students-ecarts.md`](students-ecarts.md)
- **Sprint frontend** : F2 (`SCRUM-12`)
- **Modèles Django associés** : `Student`, `Enrollment`, `Guardian`, `StudentGuardian` (`docs/modele-donnees.md`)

---

## 1. Droits et isolation multi-tenant

- Fonctionnalité : `students`
  - `SUPER_ADMIN` (`A`), `SCHOOL_ADMIN` (`A`) : lecture et écriture complètes sur l'école active (`X-School-Id` pour `SUPER_ADMIN`).
  - `TEACHER` (`L`) : **lecture seule** sur les élèves inscrits dans **ses classes affectées** (`students_visible_to`). `403` sur toute mutation.
  - `PARENT` (`L`) : lecture seule sur **ses propres enfants** (utilisé en F5 ; sur l'interface admin `/students`, la route est réservée aux rôles internes).
  - `CASHIER` (`-`) : `403` sur tous les endpoints `/api/students/`.
- Isolation multi-tenant : un élève ou un tuteur d'une autre école renvoie toujours **`404`**.

---

## 2. Schémas JSON

### 2.1 `Relationship`
Valeurs possibles (alignées sur `backend/apps/academics/models.py`) :
`"FATHER" | "MOTHER" | "TUTOR" | "OTHER" | ""`

### 2.2 `StudentGuardianDTO`
```json
{
  "guardian_id": "66666666-0000-4000-8000-000000000001",
  "first_name": "Jean",
  "last_name": "Nkomo",
  "phone": "+237 670000001",
  "email": "parent2@ecole-demo-a.test",
  "relationship": "FATHER"
}
```

### 2.3 `StudentEnrollmentSummaryDTO`
```json
{
  "id": "77777777-0000-4000-8000-000000000001",
  "classroom": "55555555-0000-4000-8000-000000000001",
  "classroom_name": "CP1",
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "academic_year_label": "2025-2026"
}
```

### 2.4 `StudentListItemDTO` et `StudentDetailDTO`
```json
{
  "id": "88888888-0000-4000-8000-000000000001",
  "school": "11111111-1111-4111-8111-111111111101",
  "matricule": "DEMO-A-0001",
  "first_name": "Samuel",
  "last_name": "Fotso",
  "birth_date": "2019-04-12",
  "gender": "M",
  "photo_url": null,
  "current_enrollment": {
    "id": "77777777-0000-4000-8000-000000000001",
    "classroom": "55555555-0000-4000-8000-000000000001",
    "classroom_name": "CP1",
    "academic_year": "22222222-0000-4000-8000-000000000001",
    "academic_year_label": "2025-2026"
  },
  "guardians": [
    {
      "guardian_id": "66666666-0000-4000-8000-000000000001",
      "first_name": "Jean",
      "last_name": "Fotso",
      "phone": "+237 670000001",
      "email": "",
      "relationship": "FATHER"
    }
  ],
  "classroom_teachers": {
    "fr_teacher": {
      "id": "99999999-0000-4000-8000-000000000001",
      "full_name": "Marie Mballa",
      "phone": "+237 670000003",
      "email": "enseignant.cp1.fr@ecole-demo-a.test"
    },
    "en_teacher": {
      "id": "99999999-0000-4000-8000-000000000002",
      "full_name": "Boris Kamga",
      "phone": "+237 670000013",
      "email": "enseignant.cp1.en@ecole-demo-a.test"
    }
  },
  "created_at": "2025-08-15T09:00:00Z",
  "updated_at": "2025-08-15T09:00:00Z"
}
```
> **Note produit sur `is_active` (optionnel)** : le modèle `Student` actuel (`backend/apps/academics/models.py`) ne possède pas de champ `is_active`. Le champ `is_active?: boolean` est donc déclaré **optionnel** dans le contrat : le frontend n'affiche et ne propose le statut actif/inactif que si l'API le renvoie dans les réponses.

---

## 3. Endpoints Élèves (`/api/students/`)

### 3.1 `GET /api/students/`
- **Query params (liste blanche)** :
  - `page`, `page_size` (défaut `20`, max `100`)
  - `classroom` : UUID d'une classe
  - `academic_year` : UUID d'une année scolaire (par défaut : **année active** de l'école pour `current_enrollment` ; si un filtre `academic_year` est passé, retourne les élèves inscrits sur cette année avec l'inscription correspondante dans `current_enrollment`)
  - `gender` : `"M" | "F"`
  - `search` : recherche sur `first_name`, `last_name`, `matricule` ou nom/téléphone d'un tuteur
  - `ordering` : `last_name` | `-last_name` | `first_name` | `-first_name` | `matricule` | `-matricule` | `created_at` | `-created_at` (défaut `last_name`)
- **Réponse `200 OK`** : `PaginatedResponse<StudentListItemDTO>`

### 3.2 `POST /api/students/` (création atomique)
Crée en **une seule transaction atomique** :
1. L'élève (`Student`), avec **`matricule` généré par le serveur** (format proposé `EDU-<SCHOOL_CODE>-<NNNN>` ou similaire, unique par école ; tout `matricule` envoyé dans le payload est ignoré).
2. L'inscription (`Enrollment`) pour `classroom` dans l'année scolaire de cette classe (typiquement l'année active ; refusé si l'année de la classe est archivée → `409` `year_archived`).
3. Les tuteurs (`Guardian` + `StudentGuardian`) fournis dans `guardians`. Si un tuteur de la même école porte déjà exactement le même `phone`, il est réutilisé (avec mise à jour non destructive éventuelle) et relié à l'élève.

- **Corps** :
```json
{
  "first_name": "Aline",
  "last_name": "Ndongo",
  "birth_date": "2018-06-14",
  "gender": "F",
  "classroom": "55555555-0000-4000-8000-000000000001",
  "guardians": [
    {
      "first_name": "Claire",
      "last_name": "Ndongo",
      "phone": "+237 677889900",
      "email": "claire.ndongo@example.test",
      "relationship": "MOTHER"
    }
  ]
}
```
- **Validations** :
  - `first_name`, `last_name` obligatoires (max 150).
  - `birth_date` obligatoire (`YYYY-MM-DD`, dans le passé).
  - `gender` dans `["M", "F"]`.
  - `classroom` obligatoire (doit appartenir à l'école courante ; sinon `400`).
  - `guardians` : liste d'au moins 1 tuteur (chaque élément exige `last_name` et `phone` valide `^\+?[0-9 ]{8,15}$`).
- **Réponse `201 Created`** : `StudentDetailDTO`

### 3.3 `GET /api/students/{id}/`
- **Réponse `200 OK`** : `StudentDetailDTO` (inclut `classroom_teachers`, `guardians`, et éventuellement `enrollments_history` pour la fiche profil).

### 3.4 `PATCH /api/students/{id}/` (modification atomique)
- **Corps** (partiel) : `first_name?`, `last_name?`, `birth_date?`, `gender?`, `classroom?`, `guardians?`, `is_active?` (si supporté).
  - `matricule` est en **lecture seule** (ignoré si envoyé).
  - Si `classroom` est fourni : met à jour l'`Enrollment` de l'année de cette classe (ou la crée si absente pour cette année) ; refusé en `409` (`year_archived`) si l'année est archivée.
  - Si `guardians` est fourni : synchronise atomiquement les liens `StudentGuardian` de l'élève.
- **Réponse `200 OK`** : `StudentDetailDTO`

### 3.5 `DELETE /api/students/{id}/`
- **Réponse `204 No Content`** si l'élève n'a pas de dépendances bloquantes.
- **Erreur `409 Conflict`** : `code: "student_has_dependencies"` si l'élève possède déjà des notes, paiements ou inscriptions sur d'autres années archivées.

### 3.6 `POST /api/students/{id}/photo/` et `DELETE /api/students/{id}/photo/`
- **Requête `POST`** : `multipart/form-data` avec le champ binaire `photo`.
- **Contraintes** :
  - Types autorisés : **PNG** (`image/png`) et **JPG/JPEG** (`image/jpeg`).
  - Taille maximale : **2 Mo** (`2 097 152` octets).
  - **Sécurité** : le serveur vérifie la signature binaire réelle (octets magiques PNG/JPEG via Pillow/imghdr, jamais le seul nom de fichier ni l'en-tête `Content-Type`) et **ré-encode l'image** afin de supprimer EXIF et contenus arbitraires.
- **Erreurs `400`** :
  - `{ "photo": ["Format non supporté. Utilisez un fichier PNG ou JPG."], "code": "invalid_image_format" }`
  - `{ "photo": ["La photo dépasse la taille maximale autorisée de 2 Mo."], "code": "file_too_large" }`
- **Réponse `200 OK`** (`POST`) : `{ "photo_url": "https://.../media/students/photos/..." }`
- **Réponse `204 No Content`** (`DELETE`) : supprime la photo.

---

## 4. Endpoints Tuteurs (`/api/students/{id}/guardians/` & `/api/guardians/`)

### 4.1 `GET /api/guardians/`
- Liste les tuteurs de l'école (filtre `search` sur nom/prénom/téléphone), paginé DRF. Utile pour rattacher un tuteur existant à un autre enfant (fratrie).

### 4.2 `POST /api/students/{id}/guardians/`
- Rattache un tuteur à l'élève :
  - Soit par `guardian_id` + `relationship?`,
  - Soit en créant/réutilisant via `{ first_name?, last_name, phone, email?, relationship? }`.
- Renvoie `409` (`code: "guardian_already_linked"`) si déjà rattaché.
- **Réponse `201 Created`** : `StudentGuardianDTO`

### 4.3 `DELETE /api/students/{id}/guardians/{guardian_id}/`
- Détache le tuteur de l'élève (`StudentGuardian`).
- Renvoie `409` (`code: "last_guardian_required"`) si la politique impose de conserver au moins un tuteur par élève (à valider avec le backend ; en F2, le frontend autorise la suppression tant que ≥ 2 tuteurs et affiche proprement l'erreur `409` si renvoyée).
- **Réponse `204 No Content`**.

---

## 5. Points à faire valider par le backend
1. Décision définitive sur `Student.is_active` (absent du modèle actuel `docs/modele-donnees.md`, marqué optionnel ici).
2. Exigence d'au moins un tuteur à la création/suppression (`last_guardian_required`) : obligatoire dès la création ou optionnel ?
3. Format exact du matricule généré automatiquement par le serveur (ex. `EDU-2025-0001` vs `DEMO-A-0001`).
4. Règle de réutilisation d'un `Guardian` par numéro de téléphone dans l'école (clé naturelle de `seed_demo_data.py`).
