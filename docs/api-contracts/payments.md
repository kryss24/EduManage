# Contrats d'API — Paiements de pension et reçus (`SCRUM-18`)

- **Statut** : `partiellement implémenté` par le backend (`SCRUM-17`), voir [`payments-ecarts.md`](payments-ecarts.md) et [`api-finance-payments.md`](../api-finance-payments.md)
- **Sprint frontend** : F4 (`SCRUM-18`)
- **Modèles Django prévus** : `TuitionPayment`, `PaymentReceipt`, `FeeConfig`, `FeeInstallment` (`docs/modele-donnees.md`)
- **Devise** : **FCFA (`XAF`)**, exclusivement en **entiers sans décimale**.

---

## 1. Règles métier et points « à valider »

> [!IMPORTANT]
> Les règles ci-dessous doivent être confirmées avec l'équipe backend et métier avant implémentation définitive :
> 1. **Droit d'annulation d'un paiement** (**à valider**) : seuls `SCHOOL_ADMIN` et `SUPER_ADMIN` peuvent annuler un paiement (`POST /api/payments/{id}/cancel/`). Un `CASHIER` reçoit **`403 Forbidden`** ; un motif textuel (≥ 3 caractères) est obligatoire.
> 2. **Calcul de l'état de retard dans le fuseau horaire de l'école** : la date de référence `today` est toujours évaluée dans `school.timezone` (ex. `Africa/Douala`), **jamais** en UTC serveur. Une tranche non soldée devient `OVERDUE` (`en retard`) dès `00:00:00` heure locale lorsque `due_date < reference_date`.
> 3. **Numérotation des reçus** : générée exclusivement côté serveur selon le format continu par école et par année **`EDU-AAAA-XXXXXX`** (ex. `EDU-2026-000001`).
> 4. **Immuabilité comptable** : un paiement n'est **jamais** supprimé (`DELETE` interdit/absent). L'annulation passe `status` à `"CANCELLED"`, conserve l'enregistrement visible dans les journaux et déduit son montant du total encaissé.
> 5. **Périmètre des transactions (F4)** : le centre financier n'affiche que les **encaissements de pensions** ; les sorties (salaires enseignants) relèveront de F5 (`teacher_salaries`).

---

## 2. Droits et isolation multi-tenant

- Fonctionnalité `FEATURE_MATRIX` : `tuition_payments`
  - `SUPER_ADMIN` (`A`, `X-School-Id` requis), `SCHOOL_ADMIN` (`A`) : accès complet (synthèse, transactions, fiches pension, enregistrement, annulation avec motif).
  - `CASHIER` (`E`) :
    - Peut consulter la synthèse financière, l'historique des transactions, rechercher des élèves/classes sur `/api/payments/*` et enregistrer des paiements (`POST /api/payments/`).
    - **Note architecture (`docs/securite.md`)** : `CASHIER` ayant `classrooms: '-'` et `students: '-'`, les endpoints `/api/payments/summary/` et `/api/payments/students/` embarquent les listes de filtres (`available_years`, `classrooms`) et identités d'élèves utiles sans appeler `/api/academics/*` ni `/api/students/*`.
    - **`403 Forbidden`** sur `POST /api/payments/{id}/cancel/`.
  - `PARENT` (`L`) :
    - Peut consulter uniquement la fiche pension et les paiements/reçus de **ses propres enfants** (`GET /api/payments/students/{id}/status/`, `GET /api/payments/?student={id}`, `GET /api/payments/{id}/`).
    - Toute requête ciblant un élève non rattaché via `StudentGuardian` renvoie **`404 Not Found`**.
    - Accès à la synthèse globale (`/api/payments/summary/`), à la liste globale des élèves (`/api/payments/students/`) ou toute mutation → **`403 Forbidden`**.
  - `TEACHER` (`-`) : **`403 Forbidden`** sur tout `/api/payments/*`.
- Isolation multi-tenant : tout élève, tranche ou paiement d'une autre école renvoie **`404 Not Found`**.

---

## 3. Règles de statut (tranche & fiche élève)

Pour une tranche `i` d'échéance `due_date` (`YYYY-MM-DD`) et une date de référence `reference_date` (date du jour dans `school.timezone`) :
- `paid_amount` = somme des `amount` des paiements `status === "VALID"` sur la tranche `i`.
- `remaining_amount = max(0, amount - paid_amount)`.
- **Statut de tranche (`installment_status`)** :
  - `"PAID"` (« Payé ») si `remaining_amount === 0`
  - `"OVERDUE"` (« En retard ») si `remaining_amount > 0` ET `due_date < reference_date`
  - `"PARTIAL"` (« Partiel ») si `remaining_amount > 0` ET `paid_amount > 0` ET `due_date >= reference_date`
  - `"PENDING"` (« À échoir ») si `paid_amount === 0` ET `remaining_amount > 0` ET `due_date >= reference_date`
- **Statut global élève (`overall_status`)** :
  - `"UNCONFIGURED"` si la classe n'a pas de `FeeConfig` pour l'année
  - `"PAID"` si `total_remaining === 0`
  - `"OVERDUE"` si au moins une tranche est `"OVERDUE"`
  - `"PARTIAL"` si `total_paid > 0` et aucune tranche `"OVERDUE"`
  - `"PENDING"` si `total_paid === 0` et aucune tranche `"OVERDUE"`

---

## 4. Schémas JSON

### 4.1 `PaymentTransactionDTO`
```json
{
  "id": "p0000000-0000-4000-8000-000000000001",
  "receipt_number": "EDU-2026-000001",
  "school": "11111111-1111-4111-8111-111111111101",
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "academic_year_label": "2025-2026",
  "student": "88888888-0000-4000-8000-000000000001",
  "student_matricule": "DEMO-A-0001",
  "student_name": "Jean Ewane",
  "classroom": "55555555-0000-4000-8000-000000000001",
  "classroom_name": "CP1",
  "installment": "f1000000-0000-4000-8000-000000000001",
  "installment_label": "Inscription",
  "amount": 50000,
  "payment_method": "CASH",
  "note": "Règlement complet inscription",
  "status": "VALID",
  "paid_at": "2026-09-12T09:15:00Z",
  "recorded_by_name": "Pauline Mvondo",
  "cancelled_at": null,
  "cancelled_by_name": null,
  "cancellation_reason": null
}
```

### 4.2 `StudentTuitionDetailDTO`
```json
{
  "student": "88888888-0000-4000-8000-000000000001",
  "matricule": "DEMO-A-0001",
  "first_name": "Jean",
  "last_name": "Ewane",
  "classroom": "55555555-0000-4000-8000-000000000001",
  "classroom_name": "CP1",
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "academic_year_label": "2025-2026",
  "is_year_archived": false,
  "school_name": "[DEMO] École Les Palmiers",
  "school_timezone": "Africa/Douala",
  "reference_date": "2026-02-15",
  "has_fee_config": true,
  "total_due": 150000,
  "total_paid": 110000,
  "total_remaining": 40000,
  "overall_status": "PARTIAL",
  "installments": [
    {
      "id": "f1000000-0000-4000-8000-000000000001",
      "order": 1,
      "label": "Inscription",
      "due_date": "2025-09-15",
      "amount": 50000,
      "paid_amount": 50000,
      "remaining_amount": 0,
      "status": "PAID"
    }
  ],
  "payments": []
}
```

---

## 5. Endpoints

### 5.1 `GET /api/payments/summary/`
Synthèse du centre financier (`SCHOOL_ADMIN`, `SUPER_ADMIN`, `CASHIER`).
- **Query params** : `academic_year` (UUID, optionnel), `classroom` (UUID, optionnel).
- **Réponse `200 OK`** :
  `{ academic_year, available_years, classrooms, school_timezone, reference_date, today_collected, month_collected, total_expected, total_collected, total_remaining, collection_rate, active_payments_count, cancelled_payments_count }`

### 5.2 `GET /api/payments/`
Historique paginé des paiements (uniquement encaissements, incluant les annulés).
- **Query params (liste blanche)** :
  - `page`, `page_size`
  - `academic_year` (UUID), `classroom` (UUID), `student` (UUID)
  - `status` : `VALID` | `CANCELLED`
  - `date_from`, `date_to` (`YYYY-MM-DD`, évalués sur la date locale de l'école)
  - `search` (élève, matricule, numéro de reçu, note)
  - `ordering` : `-paid_at` (défaut) | `paid_at` | `amount` | `-amount`
- **Réponse `200 OK`** : `PaginatedResponse<PaymentTransactionDTO>`

### 5.3 `GET /api/payments/students/`
Liste paginée des élèves avec état agrégé de pension (`SCHOOL_ADMIN`, `SUPER_ADMIN`, `CASHIER`).
- **Query params (liste blanche)** : `page`, `page_size`, `academic_year`, `classroom`, `status` (`PAID` | `PARTIAL` | `OVERDUE` | `PENDING` | `UNCONFIGURED`), `search`.
- **Réponse `200 OK`** : `PaginatedResponse<StudentTuitionSummaryDTO>` + `academic_year`, `available_years`, `classrooms`, `reference_date`.

### 5.4 `GET /api/payments/students/{student_id}/status/`
Fiche pension détaillée d'un élève (`SCHOOL_ADMIN`, `SUPER_ADMIN`, `CASHIER`, et `PARENT` pour ses enfants uniquement).
- **Query params** : `academic_year` (UUID, optionnel).
- **Réponse `200 OK`** : `StudentTuitionDetailDTO`.

### 5.5 `GET /api/payments/{id}/`
Détail complet d'un paiement/reçu (`SCHOOL_ADMIN`, `SUPER_ADMIN`, `CASHIER`, et `PARENT` pour ses enfants).
- **Réponse `200 OK`** : `PaymentReceiptDetailDTO` (inclut `school_name`, `school_city`, champs de `PaymentTransactionDTO`).

### 5.6 `POST /api/payments/`
Enregistre un paiement de pension de manière **idempotente** (`CASHIER`, `SCHOOL_ADMIN`, `SUPER_ADMIN`).
- **En-tête obligatoire** : `Idempotency-Key: <uuid>` (`400` si absent ou vide).
- **Corps** :
  ```json
  {
    "student": "88888888-0000-4000-8000-000000000001",
    "installment": "f1000000-0000-4000-8000-000000000002",
    "amount": 25000,
    "payment_method": "CASH",
    "note": "Acompte tranche 1"
  }
  ```
- **Validations (`400 Bad Request`)** :
  - `amount` : entier `> 0` et `<= remaining_amount` de la tranche.
  - `payment_method` dans `CASH | MOBILE_MONEY | BANK_TRANSFER | CHECK`.
- **Conflits (`409 Conflict`)** :
  - `year_archived` si l'année est archivée.
  - `fee_config_missing` si la classe n'a pas de pension configurée.
  - `installment_already_paid` si `remaining_amount === 0`.
  - `idempotency_conflict` si la même `Idempotency-Key` est réutilisée avec un autre payload.
- **Idempotence** : rejeu avec la même clé et le même payload → **`200 OK`** en renvoyant exactement le paiement/reçu déjà créé (`EDU-AAAA-XXXXXX`) sans créer de nouvelle écriture.
- **Création** : **`201 Created`** avec `PaymentTransactionDTO`.

### 5.7 `POST /api/payments/{id}/cancel/`
Annule un paiement existant sans le supprimer (`SCHOOL_ADMIN`, `SUPER_ADMIN` uniquement ; `CASHIER` → `403`).
- **Corps** : `{ "reason": "Erreur de saisie sur le montant" }` (`reason` obligatoire, ≥ 3 caractères → `400` sinon).
- **Conflits (`409 Conflict`)** : `payment_already_cancelled`, `year_archived`.
- **Réponse `200 OK`** : `PaymentTransactionDTO` avec `status: "CANCELLED"`.
