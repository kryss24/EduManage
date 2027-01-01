# Contrat — Réglages de l'établissement

- **Statut** : routes livrées par le backend (`SCRUM-33`), voir [`school-settings-ecarts.md`](school-settings-ecarts.md). Les effets viendront avec chaque module.
- **But** : la direction règle elle-même les règles de son école. Chaque réglage a un effet précis ; aucun n'est décoratif.

## 1. Routes

| Route | Droits |
|---|---|
| `GET /api/school-settings/` | Tout compte de l'école, parents compris (aucune donnée sensible) |
| `PATCH /api/school-settings/` | `school_settings` niveau A |

L'école est celle du compte ; un `SUPER_ADMIN` la désigne par `X-School-Id`. `PATCH` accepte un sous-ensemble des champs, ignore ceux en lecture seule et renvoie l'objet complet. Chaque modification est journalisée (`record_audit`) avec l'ancienne et la nouvelle valeur.

## 2. Champs

| Champ | Type et limites | Défaut | Effet attendu du serveur |
|---|---|---|---|
| `name`, `city`, `currency`, `timezone` | Lecture seule | | Gérés par la plateforme |
| `parent_accounts_allowed` | Lecture seule | | L'offre comprend l'espace parent (SCRUM-55) |
| `address`, `phone`, `email` | Texte ≤ 200 / 20 / 254 | `""` | Reçus (adresse, téléphone), coordonnées pour les parents |
| `head_name`, `head_title` | Texte ≤ 100 / 50 | `""`, `"Directeur"` | Affiché aux parents ; signataire des bulletins PDF |
| `default_class_capacity` | Entier 1 à 32767 ou `null` | `null` | Aucun : valeur proposée par le formulaire |
| `pass_threshold` | 0 à 20 | `10` | `pass_threshold`, `pass_status` et taux de réussite des réponses de notes |
| `grade_step` | `0.25`, `0.5` ou `1` | `0.25` | Validation des nouvelles notes ; les notes existantes restent valides |
| `appreciation_bands` | `[{ min, label }]`, `min` 0 à 20 sans doublon, une ligne à `0`, `label` ≤ 40 | Barème actuel | `appreciation` : première ligne, du plus haut au plus bas, dont `min` ≤ moyenne |
| `accepted_payment_methods` | Au moins un de `CASH`, `MOBILE_MONEY`, `BANK_TRANSFER`, `CHECK` | Tous | `POST /api/payments/` refuse les autres (`400` sur `payment_method`). Sans effet sur les salaires ni les paiements passés |
| `overdue_grace_days` | Entier 0 à 60 | `0` | Une tranche est `OVERDUE` quand échéance + délai < date du jour de l'école, partout (fiches, rapports, tableaux de bord) |
| `receipt_footer` | Texte ≤ 200 | `""` | Reçus, écran et PDF |
| `parents_see_rank` | Booléen | `true` | `rank` vaut `null` dans `/api/parent/` |
| `parents_see_class_average` | Booléen | `true` | `class_average` vaut `null` dans `/api/parent/` |
| `parents_can_write` | Booléen | `true` | `POST /api/parent/support-requests/` renvoie `403` si `false` |

Les réglages de l'appel sont décrits dans [`attendance.md`](attendance.md#2-réglages), ceux du pointage dans [`check-ins.md`](check-ins.md#2-réglages), ceux des contrôles et des alertes dans [`checks.md`](checks.md#3-réglages) et [`alerts.md`](alerts.md), ceux des heures et de la paie dans [`payroll.md`](payroll.md#5-réglages).

`updated_at` accompagne la réponse. Erreurs `400` : `{ "<champ>": ["message"] }`.

Le masquage pour les parents se fait **côté serveur** : l'interface ne reçoit pas la valeur.

## 3. Ajouts aux réponses existantes

- `GET /api/grades/grid/` : `grade_step`, pour que la règle suive une grille gardée hors connexion.
- `GET /api/payments/{id}/` : `school_address`, `school_phone`, `receipt_footer`.

## 4. Résultats déjà publiés

**Décidé le 25/12/2026** : une séquence publiée est figée. Changer ensuite le barème ou la note de passage ne modifie aucun résultat publié, à l'écran comme en PDF. La copie est faite à la publication (B4b).
