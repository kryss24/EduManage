# Écarts entre le contrat `salaries.md` et le backend (SCRUM-20)

| Sujet | Backend | Raison |
|---|---|---|
| `status` d'un paiement | `VALID` ou `CANCELLED` (contrat : `PAID`) | Un salaire peut être annulé |
| Clé réutilisée avec un autre corps | `idempotency_key_reused` (contrat : `idempotency_conflict`) | Même code que les pensions |
| `amount` | Facultatif, plafonné au double du salaire | Demandé par la mission B5b |
| `month` | Douze mois en arrière, un en avant | Évite une faute de frappe sur l'année |
| Enseignants inactifs | Absents, sauf s'ils ont été payés ce mois-là | Ils ne sont plus à payer |

## Ajouts
- `POST /api/salaries/payments/{id}/cancel/` et les champs `cancelled_at`, `cancelled_by_name`, `cancellation_reason`.
- Filtre `status` de l'historique.
- `GET /api/teachers/me/salaries/` : `/api/salaries/*` reste interdit à l'enseignant, comme le demande le contrat.

## Ajout (SCRUM-47)
- Un caissier qui enseigne ne peut pas enregistrer son propre salaire : `403`, `code: "own_salary"`. La direction le fait.
- L'enseignant voit le motif d'une annulation (`cancellation_reason`) et son salaire mensuel (`monthly_salary`) sur `GET /api/teachers/me/salaries/`, et télécharge son reçu : `GET /api/teachers/me/salaries/{id}/receipt.pdf`. Demandé par la maquette de « Mes salaires ».
