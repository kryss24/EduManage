# API — Réglages de l'établissement (SCRUM-33)

Contrat d'origine : [`api-contracts/school-settings.md`](api-contracts/school-settings.md) (champs, limites, valeurs par défaut) ; différences : [`school-settings-ecarts.md`](api-contracts/school-settings-ecarts.md).

## 1. Routes

| Route | Droits |
|---|---|
| `GET /api/school-settings/` | Tout compte de l'école, parents compris |
| `PATCH /api/school-settings/` | `school_settings`, niveau `A` (direction, `SUPER_ADMIN`) |

- L'école est celle du compte ; un `SUPER_ADMIN` envoie `X-School-Id`.
- `PATCH` accepte une partie des champs et renvoie l'objet complet. Si un champ est refusé, rien n'est enregistré : `400`, `{ "<champ>": ["message"] }`.
- `name`, `city`, `currency`, `timezone` sont ignorés ici : la direction les modifie par `PATCH /api/school/`.
- `parent_accounts_allowed`, en lecture seule : l'offre de l'école comprend l'espace parent, donc ses parents peuvent être invités.
- Le barème revient trié du plus haut au plus bas, les modes de paiement toujours dans le même ordre et sans doublon.
- Audit : `update_school_settings`, avec l'ancienne et la nouvelle valeur de chaque champ modifié. L'adresse e-mail y est masquée.

## 2. Utiliser un réglage dans un autre module

```python
from apps.tenants.school_settings import get_school_settings

settings = get_school_settings(school)
if value % settings.grade_step:
    ...
```

- C'est la seule porte d'accès : une école peut ne pas avoir de ligne en base, la fonction renvoie alors les valeurs par défaut, sans rien écrire.
- Elle fait une requête par appel : l'appeler une fois par requête HTTP, jamais dans une boucle.
- Les modes de paiement sont définis dans `apps.tenants.models.PaymentMethod`, à réutiliser par le module finance.

## 3. Où chaque réglage s'applique

**Aujourd'hui, les réglages sont enregistrés et lisibles, mais aucun module du backend ne les applique encore** : ces modules ne sont pas livrés. Chacun branchera les siens.

| Réglage | Effet | Module (prompt) |
|---|---|---|
| `grade_step` | Validation des nouvelles notes | Saisie des notes (B3b) |
| `pass_threshold`, `appreciation_bands` | Réussite, taux, appréciations | Notes (B3b), rangs et validation (B4b) |
| `accepted_payment_methods` | Refus des autres modes | Paiements (B4a) |
| `overdue_grace_days` | Date à partir de laquelle une tranche est en retard | Paiements (B4a), puis rapports (B5b) et tableaux de bord (B6b) |
| `address`, `phone`, `receipt_footer` | Imprimés sur les reçus | **Appliqué** (reçus PDF) |
| `head_name`, `head_title` | Signataire des bulletins | **Appliqué** (bulletins PDF) |
| `parents_see_rank`, `parents_see_class_average` | Valeur `null` pour les parents, côté serveur | [Espace parent](api-parent.md#résultats) |
| `parents_can_write` | `403` à l'envoi d'un message | [Espace parent](api-parent.md#4-demandes-dassistance) |
| `default_class_capacity` | Aucun : valeur proposée par le formulaire | — |

## 4. Démonstration

`seed_demo_data` règle « École Les Palmiers » et laisse « École Horizon » aux valeurs par défaut.
