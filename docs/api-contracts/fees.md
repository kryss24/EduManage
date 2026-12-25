# Contrat d'API — Configuration de la pension (`SCRUM-15`)

- **Statut** : livré par le backend (`SCRUM-14`), voir [`docs/api-finance-fees.md`](../api-finance-fees.md) et [`fees-ecarts.md`](fees-ecarts.md)
- **Sprint frontend** : F3 (`SCRUM-15`)
- **Modèles Django prévus** : `FeeConfig`, `FeeInstallment` (`docs/modele-donnees.md`)
- **Devise** : **FCFA (`XAF`)**, exclusivement en **entiers sans décimale**.

---

## 1. Droits et isolation multi-tenant

- Fonctionnalité `FEATURE_MATRIX` : `tuition_payments`
  - `SUPER_ADMIN` (`A`), `SCHOOL_ADMIN` (`A`) : lecture et écriture complètes (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `copy`) sur l'école cible (`X-School-Id` requis pour `SUPER_ADMIN`).
  - `CASHIER` (`E` sur `tuition_payments`, mais **lecture seule** sur la configuration des pensions) :
    - `GET /api/fees/*` → `200 OK`
    - Toute mutation (`POST`, `PUT`, `PATCH`, `DELETE`) sur `/api/fees/*` → **`403 Forbidden`**.
    - Note architecture (`docs/securite.md`) : comme `CASHIER` a actuellement `classrooms: '-'`, l'endpoint `/api/fees/overview/` expose directement les années et classes nécessaires à l'affichage des pensions sans appeler `/api/academics/*`.
  - `TEACHER`, `PARENT` : **`403 Forbidden`** sur `/api/fees/*`.
- Isolation multi-tenant : toute classe ou configuration appartenant à une autre école renvoie **`404 Not Found`**.

---

## 2. Schémas JSON

### 2.1 `FeeInstallmentDTO`
```json
{
  "id": "f1000000-0000-4000-8000-000000000001",
  "order": 1,
  "label": "Inscription & 1re tranche",
  "amount": 60000,
  "due_date": "2025-09-15"
}
```

### 2.2 `FeeConfigDTO`
```json
{
  "id": "f0000000-0000-4000-8000-000000000001",
  "school": "11111111-1111-4111-8111-111111111101",
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "academic_year_label": "2025-2026",
  "is_year_archived": false,
  "classroom": "55555555-0000-4000-8000-000000000001",
  "classroom_name": "CP1",
  "level_name": "CP1",
  "total_amount": 150000,
  "installments": [
    {
      "id": "f1000000-0000-4000-8000-000000000001",
      "order": 1,
      "label": "Inscription",
      "amount": 50000,
      "due_date": "2025-09-15"
    },
    {
      "id": "f1000000-0000-4000-8000-000000000002",
      "order": 2,
      "label": "Tranche 1",
      "amount": 60000,
      "due_date": "2025-11-15"
    },
    {
      "id": "f1000000-0000-4000-8000-000000000003",
      "order": 3,
      "label": "Tranche 2",
      "amount": 40000,
      "due_date": "2026-02-15"
    }
  ],
  "created_at": "2025-08-20T10:00:00Z",
  "updated_at": "2025-08-20T10:00:00Z"
}
```

### 2.3 `FeeOverviewDTO` (`GET /api/fees/overview/`)
```json
{
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "available_years": [
    {
      "id": "22222222-0000-4000-8000-000000000001",
      "label": "2025-2026",
      "is_active": true,
      "is_archived": false
    }
  ],
  "classrooms": [
    {
      "classroom": "55555555-0000-4000-8000-000000000001",
      "classroom_name": "CP1",
      "level_name": "CP1",
      "level_order": 1,
      "students_count": 15,
      "is_configured": true,
      "config": { "...": "FeeConfigDTO | null" }
    }
  ]
}
```

---

## 3. Endpoints

### 3.1 `GET /api/fees/overview/`
- **Query params** :
  - `academic_year` (UUID, optionnel — par défaut l'année active de l'école, sinon la plus récente).
- **Réponse `200 OK`** : `FeeOverviewDTO` (liste toutes les classes de l'année sélectionnée triées par `level_order` puis `classroom_name`, avec leur configuration si présente).

### 3.2 `GET /api/fees/configs/`
- **Query params (liste blanche)** :
  - `page`, `page_size`
  - `academic_year` (UUID)
  - `classroom` (UUID)
  - `search` (nom de classe ou libellé d'année)
  - `ordering` : `classroom_name` | `-classroom_name` | `total_amount` | `-total_amount`
- **Réponse `200 OK`** : `PaginatedResponse<FeeConfigDTO>`

### 3.3 `PUT /api/fees/classrooms/{classroom_id}/config/`
Crée ou met à jour atomiquement la configuration de pension d'une classe pour son année scolaire.
- **Corps** :
```json
{
  "total_amount": 150000,
  "installments": [
    { "label": "Inscription", "amount": 50000, "due_date": "2025-09-15" },
    { "label": "Tranche 1", "amount": 60000, "due_date": "2025-11-15" },
    { "label": "Tranche 2", "amount": 40000, "due_date": "2026-02-15" }
  ]
}
```
- **Validations (`400 Bad Request`)** :
  - `total_amount` : entier `>= 0` (refus des décimales).
  - `installments` : tableau d'au moins 1 tranche (et si `total_amount > 0`, chaque tranche `amount` est un entier `> 0` ; si `total_amount === 0`, la somme des tranches doit être `0`).
  - Chaque tranche : `label` non vide, `due_date` valide au format `YYYY-MM-DD`.
  - **Règle d'égalité** : `sum(installments.amount) === total_amount` — sinon `400` avec `{ "installments": ["La somme des tranches doit être exactement égale au montant total de la pension."] }`.
- **Conflits (`409 Conflict`)** :
  - `year_archived` si l'année scolaire de la classe est archivée.
  - `fee_config_has_payments` (à partir de F4) si des paiements empêchent la modification destructive d'une tranche déjà payée.
- **Réponse `200 OK`** : `FeeConfigDTO`

### 3.4 `POST /api/fees/configs/`
Crée une nouvelle configuration (utilisé notamment par l'import Excel en masse).
- **Corps** : `{ "classroom": "<uuid>", "total_amount": 150000, "installments": [...] }`
- **Conflit (`409 Conflict`)** : `fee_config_already_exists` si la classe possède déjà une configuration (utiliser `PUT /api/fees/classrooms/{id}/config/` pour mettre à jour).
- **Réponse `201 Created`** : `FeeConfigDTO`

### 3.5 `POST /api/fees/copy/`
Copie la configuration de pension d'une classe source vers une ou plusieurs classes cibles de la même école et de la même année scolaire.
- **Corps** :
```json
{
  "source_classroom": "55555555-0000-4000-8000-000000000001",
  "target_classrooms": [
    "55555555-0000-4000-8000-000000000002",
    "55555555-0000-4000-8000-000000000003"
  ],
  "overwrite": false
}
```
- **Règles métier** :
  - Au moins 1 classe cible différente de `source_classroom`.
  - `source_classroom` doit déjà posséder une configuration (`400` sinon).
  - Toutes les classes cibles doivent appartenir à la même école (`404` sinon) et à la même année scolaire non archivée (`400` / `409 year_archived`).
  - Si `overwrite=false` et qu'au moins une classe cible est déjà configurée → **`409 Conflict`** (`code: "target_already_configured"`).
- **Réponse `200 OK`** :
```json
{
  "copied_count": 2,
  "configs": ["...FeeConfigDTO"]
}
```

### 3.6 `DELETE /api/fees/configs/{id}/`
- Supprime une configuration non encore utilisée par des paiements (`204 No Content`), ou `409` (`year_archived` / `fee_config_has_payments`).
