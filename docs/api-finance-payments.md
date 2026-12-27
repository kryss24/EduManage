# API — Paiements et reçus (SCRUM-17)

Contrat d'origine : [`api-contracts/payments.md`](api-contracts/payments.md) ; différences : [`payments-ecarts.md`](api-contracts/payments-ecarts.md). Pensions et tranches : [`api-finance-fees.md`](api-finance-fees.md).

Tous les montants sont des **entiers en FCFA**.

## 1. Droits (`tuition_payments`)

| Rôle | Accès |
|---|---|
| `SCHOOL_ADMIN`, `SUPER_ADMIN` (avec `X-School-Id`) | Tout, annulation comprise |
| `CASHIER` | Encaisse et consulte. N'annule pas (`403`). N'encaisse pas pour son propre enfant (`403 own_child_payment`) : la direction le fait |
| `PARENT` | Lit les paiements, reçus et fiches de ses enfants |
| `TEACHER` | Aucun |

Le caissier n'a pas accès aux élèves ni aux classes : ces routes lui donnent le nom, le matricule et la classe, rien de plus.

## 2. Routes

| Méthode et route | Effet |
|---|---|
| `POST /api/payments/` | Encaisse. En-tête `Idempotency-Key` (UUID) obligatoire |
| `GET /api/payments/` | Historique, annulés et [salaires](api-finance-salaries-reports.md#3-entrées-et-sorties) compris. Filtres `academic_year`, `classroom`, `student`, `status`, `date_from`, `date_to`, `entry_type` ; `search` ; `ordering` : `paid_at`, `amount` |
| `GET /api/payments/{id}/` | Reçu complet : montant en lettres, code d'intégrité, coordonnées de l'école |
| `POST /api/payments/{id}/cancel/` | Annule. `reason` : 5 à 500 caractères |
| `GET /api/payments/receipts/verify/?number=&code=` | Vérifie un reçu |
| `GET /api/payments/summary/` | Synthèse. Filtres `academic_year`, `classroom` |
| `GET /api/payments/students/` | Élèves actifs et état de leur pension. Filtres `academic_year`, `classroom`, `status`, `search` |
| `GET /api/payments/students/{id}/status/` | Fiche de pension d'un élève. `reserved_to_direction` : vrai si la caisse regarde son propre enfant |

## 3. Encaisser

- L'élève est inscrit dans la classe de la tranche ; l'année n'est pas archivée ; le mode de paiement est accepté par l'école.
- **FIN-02** : le cumul des paiements valides ne dépasse jamais la tranche. Deux paiements simultanés passent l'un après l'autre.
- **FIN-01** : le reçu `EDU-AAAA-XXXXXX` est créé dans la même transaction. `AAAA` est l'année civile, à l'heure de l'école. La suite est propre à chaque école, sans trou ni doublon. Un numéro ne resert jamais, même après une annulation.
- Une tranche se paie **en autant de versements que voulu**, chacun avec son reçu.
- Un paiement n'est jamais supprimé ni modifié : il s'annule.

### Requête rejouée
Même clé et même corps : la première réponse est renvoyée (`200` au lieu de `201`), sans nouveau paiement. Même clé et autre corps : `409 idempotency_key_reused`. Une requête refusée peut être corrigée avec la même clé.

La réponse est gardée 48 h (`apps/core/idempotency.py`, réutilisable). Au-delà, la clé reste liée au paiement : la rejouer renvoie `409`, jamais un second paiement.

## 4. Annuler

Définitif. Le paiement et son reçu restent visibles, marqués annulés, et sortent de tous les totaux. Impossible dans une année archivée.

## 5. Statut d'une tranche

`PAID` ; `OVERDUE` dès le lendemain de l'échéance, délai de grâce de l'école compris ; `PARTIAL` ; `PENDING`. La date du jour est celle du fuseau de l'école.

## 6. Synthèse

- **FIN-03** : `collection_rate` = encaissé ÷ attendu, calculé en entiers, à une décimale. Il ne vaut jamais 100 tant qu'il reste un franc à encaisser. Les montants exacts sont fournis à côté.
- Un élève parti ne doit plus rien, mais ce qu'il a versé reste compté : attendu = encaissé + restant.
- `today_collected` et `month_collected` réunissent toutes les années scolaires, sauf si `academic_year` est demandé : ils correspondent ainsi à l'argent en caisse.

## 7. Reçu infalsifiable

`integrity_code` (`XXXX-XXXX-XXXX-XXXX`) est un HMAC-SHA256 abrégé de l'école, du numéro, de l'élève, du montant et de la date. La vérification le recalcule : un reçu retouché, ou un montant modifié directement en base, est refusé. Un numéro inconnu et un code faux donnent la même réponse.

> [!WARNING]
> **`RECEIPT_SIGNING_KEY` est obligatoire en production** : sans elle, l'application refuse de démarrer. La poser sur le serveur **avant** de déployer cette version.
>
> - 32 caractères au moins, différente de `SECRET_KEY` et de `JWT_SIGNING_KEY` : `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
> - La sauvegarder et ne jamais la changer : les reçus déjà remis ne seraient plus vérifiables.

## 8. Erreurs

| Code | `code` | Cas |
|---|---|---|
| 400 | — | Champ invalide, montant supérieur au reste dû (le message donne le reste), en-tête absent |
| 404 | — | Élève, tranche ou paiement inconnu, d'une autre école ou hors de portée |
| 409 | `installment_already_paid` | Tranche soldée |
| 409 | `fee_config_missing` | La classe de l'élève n'a pas de pension |
| 409 | `payment_already_cancelled` | Seconde annulation |
| 409 | `idempotency_key_reused` | Clé déjà utilisée |
| 409 | `year_archived` | Année archivée |

## 9. Effets sur les autres modules

- **Pensions** : une tranche qui a un paiement, même annulé, ne peut pas être supprimée, ni passer sous le plus gros montant payé par un élève.
- **Élèves** : un élève qui a payé ne peut ni changer de classe dans l'année (`409 student_has_payments`, sauf si ses paiements sont annulés), ni être supprimé.

## 10. Audit (SEC-02)

`record_payment` et `cancel_payment` : opérateur, numéro de reçu, élève, tranche, montant. Le motif d'annulation reste sur le paiement.

## 11. Limites

- Un versement qui couvre deux tranches se saisit en deux paiements.
- La date d'un paiement est celle de sa saisie : pas d'antidatage.
- Pas de remise ni de bourse par élève.
