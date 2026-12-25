# API — Pension et tranches (SCRUM-14)

Contrat d'origine : [`api-contracts/fees.md`](api-contracts/fees.md) ; différences : [`fees-ecarts.md`](api-contracts/fees-ecarts.md).

Tous les montants sont des **entiers en FCFA**.

## 1. Droits (`tuition_payments`)

| Rôle | Accès |
|---|---|
| `SCHOOL_ADMIN`, `SUPER_ADMIN` (avec `X-School-Id`) | Tout |
| `CASHIER` | Lecture. Il encaisse, il ne fixe pas les prix |
| `PARENT` | Lecture des pensions des classes de ses enfants, sans `students_count` ni `expected_total` |
| `TEACHER` | Aucun |

Une ressource hors de portée renvoie `404`.

## 2. Routes

| Méthode et route | Effet |
|---|---|
| `GET /api/fees/overview/` | Toutes les classes d'une année et leur pension. `academic_year` facultatif : à défaut, l'année active, sinon la plus récente |
| `GET /api/fees/configs/`, `GET /api/fees/configs/{id}/` | Pensions. Filtres `academic_year`, `classroom` ; `search` ; `ordering` : `classroom_name`, `total_amount` |
| `PUT /api/fees/classrooms/{classroom_id}/config/` | Crée ou remplace la pension et toutes ses tranches |
| `POST /api/fees/configs/` | Crée ; refuse si la classe a déjà une pension |
| `POST /api/fees/copy/` | Copie vers d'autres classes, toutes ou aucune |
| `DELETE /api/fees/configs/{id}/` | Supprime |

## 3. Règles

- **Une pension par classe**, donc par année, avec 1 à 12 tranches.
- Montants supérieurs à 0. `1500.0` et `"1500"` sont refusés. Une classe sans pension reste simplement non configurée.
- La somme des tranches est égale au total.
- Les échéances sont dans l'année scolaire, chacune après la précédente.
- `expected_total` = montant par élève × élèves actifs de la classe.
- Une classe qui a une pension ne peut pas être supprimée.
- **Copie** : `overwrite: true` est nécessaire pour remplacer une pension existante. Vers une autre année, les échéances sont décalées d'autant d'années ; si l'une tombe hors de l'année cible, rien n'est copié et l'erreur nomme la classe.
- **Remplacement** : les tranches sont reconnues à leur position et gardent leur identifiant.

## 4. Paiements (B4a)

`apps/finance/locks.py` est le seul fichier à brancher : `paid_amount` y renvoie `0` tant que les paiements n'existent pas. Les règles qui en dépendent sont déjà écrites et testées : une tranche payée ne peut être ni supprimée, ni passer sous le plus gros montant payé par un élève ; sa pension ne peut être ni supprimée ni écrasée par une copie.

## 5. Erreurs

| Code | `code` | Cas |
|---|---|---|
| 400 | — | `{ "<champ>": ["message"] }` ; pour `installments`, le message donne le numéro de la tranche |
| 409 | `fee_config_already_exists` | Création sur une classe déjà configurée |
| 409 | `target_already_configured` | Copie sans `overwrite` |
| 409 | `fee_config_has_payments` | Tranche ou pension protégée par des paiements |
| 409 | `year_archived` | Année archivée |

## 6. Limites

- **Pas de montant particulier par élève** : ni remise, ni bourse, ni tarif fratrie.
- Changer les dates d'une année scolaire ne vérifie pas les échéances déjà saisies.

## 7. Montants en lettres

`apps/finance/money.py` : `amount_in_words(150000)` → « cent cinquante mille francs CFA », `format_amount(150000)` → « 150 000 FCFA ». Pour les reçus (B5a).

## 8. Audit

`create_fee_config`, `update_fee_config` (anciennes et nouvelles valeurs), `delete_fee_config`, `copy_fee_config`.
