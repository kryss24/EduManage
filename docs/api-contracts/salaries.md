# Contrats d'API — Salaires des enseignants (`SCRUM-21`)

- **Statut** : `implémenté` par le backend (`SCRUM-20`), voir [`salaries-ecarts.md`](salaries-ecarts.md) et [`api-finance-salaries-reports.md`](../api-finance-salaries-reports.md)
- **Sprint frontend** : F5 (`SCRUM-21`)
- **Modèles Django prévus** : `Teacher.monthly_salary`, `TeacherSalaryPayment` (à créer)
- **Devise** : **FCFA (`XAF`)**, exclusivement en **entiers sans décimale**.

---

## 1. Règles métier et points « à valider »

> [!IMPORTANT]
> 1. **Confidentialité stricte des salaires** (`docs/securite.md`) : seuls `SUPER_ADMIN`, `SCHOOL_ADMIN` et `CASHIER` peuvent consulter et payer les salaires. `TEACHER` et `PARENT` reçoivent **`403 Forbidden`** sur `/api/salaries/*`.
> 2. **Unicité par mois** (**à valider**) : un seul versement actif par `(teacher, month)` (format `YYYY-MM`). Une deuxième tentative pour le même mois renvoie **`409 Conflict`** (`code: "salary_already_paid"`).
> 3. **Intégration dans le Centre financier** : tout paiement de salaire apparaît comme une **sortie** (`entry_type: "EXPENSE"`) dans l'historique des transactions `/api/payments/` et les agrégats du centre financier.

---

## 2. Endpoints

### 2.1 `GET /api/salaries/teachers/`
Liste paginée des enseignants de l'école avec leur salaire mensuel configuré et l'état de paiement pour le mois sélectionné.
- **Query params (liste blanche)** :
  - `month` (`YYYY-MM`, défaut : mois courant dans `school.timezone`)
  - `status` (`PAID` | `UNPAID`)
  - `search` (nom, prénom, e-mail)
  - `page`, `page_size`
- **Réponse `200 OK`** : `PaginatedResponse<TeacherSalarySummaryDTO>` + `month`, `total_monthly_payroll`, `paid_count`, `unpaid_count`, `paid_total_for_month`.

```json
{
  "count": 12,
  "next": null,
  "previous": null,
  "month": "2026-12",
  "total_monthly_payroll": 1850000,
  "paid_count": 4,
  "unpaid_count": 8,
  "paid_total_for_month": 620000,
  "results": [
    {
      "teacher": "99999999-0000-4000-8000-000000000001",
      "first_name": "Carine",
      "last_name": "Fotso",
      "email": "enseignant.cp1.fr@ecole-demo-a.test",
      "language_section": "FR",
      "is_active": true,
      "monthly_salary": 150000,
      "month_status": "PAID",
      "latest_payment": {
        "id": "s0000000-0000-4000-8000-000000000001",
        "reference": "SAL-2026-000001",
        "month": "2026-12",
        "amount": 150000,
        "paid_at": "2026-12-05T10:00:00Z",
        "recorded_by_name": "Pauline Mvondo"
      }
    }
  ]
}
```

### 2.2 `GET /api/salaries/payments/`
Historique paginé des paiements de salaire.
- **Query params (liste blanche)** : `teacher` (UUID), `month` (`YYYY-MM`), `page`, `page_size`.
- **Réponse `200 OK`** : `PaginatedResponse<SalaryPaymentDTO>`.

### 2.3 `POST /api/salaries/payments/`
Enregistre un paiement de salaire (`CASHIER`, `SCHOOL_ADMIN`, `SUPER_ADMIN`).
- **En-tête obligatoire** : `Idempotency-Key: <uuid>` (`400` si absent ; rejeu même clé + même corps → `200 OK`, corps différent → `409 idempotency_conflict`).
- **Corps** :
```json
{
  "teacher": "99999999-0000-4000-8000-000000000001",
  "month": "2026-12",
  "amount": 150000,
  "payment_method": "BANK_TRANSFER",
  "note": "Salaire décembre 2026"
}
```
- **Validations (`400`)** : `amount` entier `> 0`, `month` valide `YYYY-MM`, `payment_method` valide.
- **Conflits (`409`)** : `salary_already_paid` si l'enseignant a déjà un paiement pour ce mois.
- **Réponse `201 Created`** : `SalaryPaymentDTO`.
