# Écarts entre le contrat `reports.md` et le backend (SCRUM-20)

| Sujet | Backend | Raison |
|---|---|---|
| Total attendu | Un élève parti n'est compté que pour ce qu'il a versé | Mêmes chiffres que la synthèse des paiements |
| `students_count` | Élèves actifs | Idem |
| Taux | Jamais 100 tant qu'il reste à encaisser | L'arrondi afficherait 100 % à tort |
| `installment_label` avec `overdue_only` | C'est cette tranche qui doit être en retard | La simulation acceptait un retard sur une autre |
| Statut dans le CSV | En français (« En retard ») | Le fichier est lu par des personnes |
| Recherche | Nom, prénom, matricule | La classe a son propre filtre |

## Ajouts
- `overdue_amount` par classe, `days_overdue` par élève, `min_days_overdue` et `ordering` sur les impayés.
- `GET /api/reports/balance/` et `GET /api/reports/transactions/export.csv`.

## À faire côté frontend au moment du branchement
- Bouton d'export de l'historique, écran du solde.
