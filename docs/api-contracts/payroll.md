# Contrat — Heures des vacataires et paie

- **Statut** : backend et écrans livrés (`SCRUM-53`).
- **But** : payer un vacataire à l'heure validée, et montrer à la direction les cours non faits des permanents.
- **Offre** : Premium (`hourly_pay`), avec le pointage activé. Sinon `403 plan_feature_unavailable` ou `409 check_in_disabled`.

Les mois s'écrivent `AAAA-MM` ; sans `month`, c'est le mois en cours. Les durées sont en **minutes**, les montants en FCFA sans décimale.

## 1. Routes

Lecture : `teacher_salaries` niveau L (direction et caisse). Décisions : **direction de l'école seulement** (`403 direction_only` pour le super administrateur).

| Route | Effet |
|---|---|
| `GET /api/payroll/hours/?month=` | Totaux du mois, vacataire par vacataire |
| `GET /api/payroll/teachers/{id}/hours/?month=` | `summary` et `hours` : chaque cours, avec le pointage et l'appel |
| `POST /api/payroll/hours/decide/` avec `{ hours, status, reason? }` | Valide (`VALIDATED`), rejette (`REJECTED`, motif obligatoire) ou retire la décision (`PENDING`). Tout ou rien. `204` |
| `POST /api/payroll/corrections/{cours}/` avec `{ reason }` | Cours déjà payé : retiré du prochain salaire, ou ajouté s'il n'avait pas été payé. `204` |
| `DELETE /api/payroll/corrections/{cours}/` | Retire une correction pas encore réglée. `204` |
| `GET /api/payroll/permanents/?month=` | Cours non faits, retards et retenue proposée |
| `PUT /api/payroll/teachers/{id}/deduction/` avec `{ month, amount, reason }` | Retenue décidée ; `amount: 0` : ne rien retenir |
| `GET /api/payroll/payslip/?teacher=&month=` | Détail du salaire à payer. Toutes les offres |
| `GET /api/teachers/me/hours/?month=` | Ses propres heures. `summary: null` : pas de suivi pour ce mois ou ce contrat |

## 2. Quand une heure compte

Un cours **prévu** à l'emploi du temps et **terminé** est relevé. Il est proposé à la validation (`PENDING`) si l'arrivée est notée et l'appel terminé. Sinon il est `NOT_COUNTED`, avec une `cause` :

| `cause` | Sens |
|---|---|
| `BEFORE_START` | Le pointage n'était pas encore en route |
| `NO_CHECK_IN` | Aucun pointage |
| `ABSENT` | Enseignant noté absent |
| `TOO_LATE` | Arrivé plus de `uncounted_after_minutes` après le début du cours |
| `NO_ROLL_CALL` | Appel non terminé |

- La direction peut valider un cours non compté.
- Tant que personne n'a décidé, l'état suit les corrections du pointage et de l'appel.
- Un jour sans aucun appel ni aucune arrivée n'est pas relevé : sans doute un jour férié.
- Un remplaçant vacataire est payé pour le cours qu'il remplace.
- Un emploi du temps changé ne touche pas aux cours déjà relevés (`record_hours`, [`deploiement-cron.md`](../deploiement-cron.md)).

## 3. Payer

- Montant = heures validées × taux horaire **du jour du paiement**, au franc le plus proche. Il ne se choisit pas : un autre montant est refusé (`409 amount_changed`).
- Impossible tant que des heures attendent (`409 hours_pending`), ou si le total n'est pas positif (`409 nothing_to_pay`).
- **Une heure payée ne change plus** (`409 hour_already_paid`). Une erreur passe par une correction, au taux payé ce mois-là.
- Un cours validé après le versement du mois est payé avec le salaire suivant (`LATE_HOURS`).
- Le versement garde ses `lines` : `HOURS`, `LATE_HOURS`, `CORRECTION`, `SALARY`, `DEDUCTION`, `ADJUSTMENT`. Elles figurent sur le reçu et dans « Mes salaires ».
- Annuler un versement rend ses heures. Refusé si un salaire suivant les a déjà corrigées (`409 salary_corrected_later`).

## 4. Permanents

- `proposed` = salaire mensuel ÷ heures prévues du mois × heures non faites. `0` si l'école ne propose pas de retenue.
- Un retard est montré, jamais retenu. Un cours est « non fait » sans arrivée avant sa fin ; l'appel n'entre pas en compte.
- Rien n'est retenu sans décision. La retenue reste sous le salaire et se change jusqu'au paiement.
- Refus : `deductions_disabled`, `no_monthly_salary`, `salary_already_paid`.

## 5. Réglages

Dans `/api/school-settings/` : `uncounted_after_minutes` (60 au départ, de 1 à 240) et `suggest_deductions` (`false` au départ).
