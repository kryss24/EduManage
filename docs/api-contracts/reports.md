# Contrats d'API — Rapports financiers (`SCRUM-21`)

- **Statut** : `implémenté` par le backend (`SCRUM-20`), voir [`reports-ecarts.md`](reports-ecarts.md) et [`api-finance-salaries-reports.md`](../api-finance-salaries-reports.md)
- **Sprint frontend** : F5 (`SCRUM-21`)
- **Devise** : **FCFA (`XAF`)**, exclusivement en **entiers sans décimale**.

---

## 1. Droits et isolation multi-tenant

- Fonctionnalité `FEATURE_MATRIX` : `financial_reports`
  - `SUPER_ADMIN` (`A`, `X-School-Id` requis), `SCHOOL_ADMIN` (`A`), `CASHIER` (`L`) : lecture des taux de recouvrement, liste des impayés et export CSV.
  - `TEACHER` (`-`), `PARENT` (`-`) : **`403 Forbidden`** sur `/api/reports/*`.
- Isolation multi-tenant : données filtrées strictement sur l'école courante (`404` si classe/année d'une autre école).

---

## 2. Endpoints

### 2.1 `GET /api/reports/recovery/`
Taux de recouvrement global et par classe pour une année scolaire.
- **Query params** : `academic_year` (UUID, optionnel — défaut : année active).
- **Réponse `200 OK`** :
```json
{
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "academic_year_label": "2025-2026",
  "available_years": [{ "id": "...", "label": "2025-2026", "is_active": true, "is_archived": false }],
  "reference_date": "2026-12-17",
  "total_expected": 4350000,
  "total_collected": 680000,
  "total_remaining": 3670000,
  "overall_recovery_rate": 15.6,
  "classrooms": [
    {
      "classroom": "55555555-0000-4000-8000-000000000001",
      "classroom_name": "CP1",
      "level_name": "CP1",
      "students_count": 15,
      "configured": true,
      "total_expected": 2175000,
      "total_collected": 680000,
      "total_remaining": 1495000,
      "recovery_rate": 31.3,
      "overdue_students_count": 14
    }
  ]
}
```

### 2.2 `GET /api/reports/unpaid/`
Liste paginée des élèves présentant un reste à payer (ou en retard sur une tranche).
- **Query params (liste blanche)** :
  - `page`, `page_size`
  - `academic_year` (UUID)
  - `classroom` (UUID)
  - `installment_label` (libellé de tranche, ex. `"Inscription"`, `"Tranche 1"`)
  - `overdue_only` (`true` | `false`, défaut `false` — si `true`, filtre les élèves ayant au moins une tranche échue impayée)
  - `search` (nom, prénom, matricule)
- **Réponse `200 OK`** : `PaginatedResponse<UnpaidStudentReportItemDTO>` + `available_installment_labels: string[]` + `summary: { students_count, total_remaining, total_overdue }`.

### 2.3 `GET /api/reports/unpaid/export.csv`
Exporte les résultats filtrés au format CSV.
- **Query params** : mêmes filtres que `/api/reports/unpaid/` (`academic_year`, `classroom`, `installment_label`, `overdue_only`, `search`).
- **Réponse `200 OK`** :
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="impayes-2025-2026.csv"`
  - Séparateur `;` et BOM UTF-8 (`\uFEFF`) pour ouverture directe dans Excel.
