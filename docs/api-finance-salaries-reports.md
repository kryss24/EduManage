# API — Salaires et rapports financiers (SCRUM-20)

Contrats d'origine : [`salaries.md`](api-contracts/salaries.md) et [`reports.md`](api-contracts/reports.md) ; différences : [`salaries-ecarts.md`](api-contracts/salaries-ecarts.md) et [`reports-ecarts.md`](api-contracts/reports-ecarts.md). Tous les montants sont des **entiers en FCFA**.

## 1. Routes et droits

| Route | Direction | Caissier | Enseignant | Parent |
|---|---|---|---|---|
| `GET /api/salaries/teachers/` | Oui | Oui | 403 | 403 |
| `GET`, `POST /api/salaries/payments/` | Oui | Oui | 403 | 403 |
| `POST /api/salaries/payments/{id}/cancel/` | Oui | 403 | 403 | 403 |
| `GET /api/teachers/me/salaries/` et `…/{id}/receipt.pdf` | 403 | 403 | **Les siens** | 403 |
| `GET /api/reports/recovery/`, `…/unpaid/`, `…/balance/` | Oui | Oui | 403 | 403 |
| `GET /api/reports/unpaid/export.csv`, `…/transactions/export.csv` | Oui | Oui | 403 | 403 |

Un `SUPER_ADMIN` a les droits de la direction et envoie `X-School-Id`. Une autre école : `404`.

## 2. Payer un salaire

- `Idempotency-Key` (UUID) obligatoire, comme pour une pension : un envoi répété ne paie pas deux fois.
- **Un seul paiement valide par enseignant et par mois** (`409 salary_already_paid`), garanti aussi par la base. Après une annulation, le mois peut être payé de nouveau.
- `amount` est facultatif : par défaut, le salaire mensuel. Il est refusé au-delà du **double** de ce salaire (un 13e mois passe), ou de 2 000 000 F si l'enseignant n'a pas de salaire enregistré.
- `month` (`AAAA-MM`) : de douze mois en arrière au mois prochain.
- Un enseignant désactivé ne peut pas être payé.
- Référence `SAL-AAAA-XXXXXX`, propre à l'école et à l'année civile ; elle ne resert jamais.
- Un paiement ne se modifie ni ne se supprime. L'annulation demande un motif de 5 à 500 caractères. Un enseignant déjà payé ne peut plus être supprimé, seulement désactivé.

### Liste du mois
`GET /api/salaries/teachers/?month=&status=PAID|UNPAID&search=`. Elle montre les enseignants actifs, et ceux partis depuis mais payés ce mois-là. Les totaux portent sur toute l'école, quels que soient les filtres.

### Ce que voit l'enseignant
Ses versements : mois, montant, référence, statut, date, et le motif d'une annulation. `monthly_salary`, à côté des résultats, donne le montant attendu pour les mois pas encore payés. La note et les auteurs restent internes. Aucun paramètre ne permet de demander ceux d'un collègue.

`GET /api/teachers/me/salaries/{id}/receipt.pdf` : son reçu, en A5. Un salaire annulé n'en a pas (`404`). Le téléchargement est audité (`download_salary_receipt`), sans le montant.

## 3. Entrées et sorties

`GET /api/payments/` réunit les pensions (`INCOME`) et les salaires (`EXPENSE`), avec les mêmes filtres, le même tri et la même pagination.

- Filtre `classroom` ou `student` : aucun salaire. Filtre `academic_year` : les salaires des mois de cette année scolaire.
- Un parent ne reçoit jamais de ligne `EXPENSE`.
- `GET /api/payments/summary/` donne `month_expenses`, les salaires payés pendant le mois civil, pour toute l'école.

## 4. Rapports

### Recouvrement : `GET /api/reports/recovery/?academic_year=`
Même calcul que la synthèse des paiements (`apps/finance/recovery.py`) : les chiffres sont toujours identiques.

### Impayés : `GET /api/reports/unpaid/`
Élèves actifs qui doivent encore de l'argent.

| Paramètre | Effet |
|---|---|
| `academic_year`, `classroom`, `search` | Restreignent les élèves |
| `installment_label` | Cette tranche n'est pas soldée |
| `overdue_only=true` | Une tranche est en retard, délai de grâce compris |
| `min_days_overdue=30` | Une tranche est en retard, échue depuis 30 jours ou plus |
| `ordering` | `total_remaining` (défaut, décroissant), `overdue_amount`, `days_overdue`, `student_name`, `classroom_name` |

Combinés, ces critères portent sur **la même tranche**. Une tranche payée en plusieurs fois reste dans la liste, pour ce qui manque, jusqu'à ce qu'elle soit soldée.

`guardian_phone` est le téléphone du premier tuteur enregistré, pour le rappeler.

### Solde : `GET /api/reports/balance/?date_from=&date_to=`
Encaissements moins salaires payés, d'après la **date de paiement**, au total et mois par mois. Par défaut : du 1er du mois à aujourd'hui ; trois ans au plus. Le solde peut être négatif. `monthly_payroll` est la masse salariale prévue : la somme des salaires mensuels des enseignants actifs.

## 5. Exports CSV

- Séparateur `;`, UTF-8 avec BOM : le fichier s'ouvre directement dans Excel.
- **Formules neutralisées** : un texte commençant par `=`, `+`, `-` ou `@` reçoit une apostrophe. Un téléphone s'affiche donc `'+237…`.
- Envoi au fil de l'eau : l'historique n'est jamais entièrement en mémoire.
- Impayés : mêmes filtres que la liste, classés par classe puis par nom.
- Historique : mêmes filtres et même tri que `/api/payments/`. Un montant annulé a sa propre colonne : additionner « Entrée » et « Sortie » donne le vrai mouvement de caisse.

Pour un autre export : `apps/core/csv_export.py`.

## 6. Audit

`record_salary`, `cancel_salary` : opérateur, référence, enseignant, mois, **sans le montant**. `export_unpaid`, `export_transactions` : qui a exporté.

## 7. Limites

- Pas de paiement d'un salaire en plusieurs fois, ni de bulletin de paie.
- Seuls les salaires comptent comme sorties : loyer, fournitures et autres dépenses ne sont pas gérés. Le solde n'est donc pas le résultat comptable de l'école.
