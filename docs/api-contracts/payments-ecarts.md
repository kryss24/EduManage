# Écarts entre le contrat `payments.md` et le backend (SCRUM-17)

| Sujet | Backend | Raison |
|---|---|---|
| Motif d'annulation | 5 caractères au moins (contrat : 3) | Demandé par la mission B4a |
| Clé réutilisée avec un autre corps | `idempotency_key_reused` (contrat : `idempotency_conflict`) | Même code que [`idempotence.md`](idempotence.md) |
| Format de la clé | UUID exigé | Conforme au contrat ; la simulation accepte tout |
| Tranche inconnue | `404` (simulation : `409 fee_config_missing`) | Règle commune des ressources introuvables |
| Total attendu | Un élève parti n'est compté que pour ce qu'il a versé | Il ne doit plus rien |
| Encaissé du jour et du mois | Toutes les années, sauf filtre | Correspond à la caisse |
| Taux | Jamais 100 tant qu'il reste à encaisser | L'arrondi afficherait 100 % à tort |
| Liste des paiements d'un parent | Sans `student` : ceux de tous ses enfants (simulation : `403`) | Aucun risque, un appel de moins |
| Changement de classe | Refusé si l'élève a payé | Ses paiements visent les tranches de sa classe |

## Ajouts
- Synthèse : `overdue_amount`, `overdue_students_count`.
- Reçu : `integrity_code`, `amount_in_words`, `school_address`, `school_phone`, `receipt_footer`.
- `GET /api/payments/receipts/verify/`.
- Lignes `EXPENSE` (salaires) et `month_expenses` : voir [`api-finance-salaries-reports.md`](../api-finance-salaries-reports.md). Les identifiants d'élève, de classe, de tranche et d'année y sont vides (`""`), comme dans la simulation.

## À faire côté frontend au moment du branchement
- Exiger 5 caractères pour le motif d'annulation.
- Traduire `idempotency_key_reused` et `student_has_payments`.
- Garder la même `Idempotency-Key` tant qu'aucune réponse n'est reçue, en changer ensuite.
