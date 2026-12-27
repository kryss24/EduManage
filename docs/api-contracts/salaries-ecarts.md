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

## À faire côté frontend au moment du branchement
- Bouton et fenêtre d'annulation d'un salaire, pour la direction.
- Page « Mes salaires » dans l'espace enseignant.
- Traduire `payment_already_cancelled` et `idempotency_key_reused`.
