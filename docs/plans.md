# Offres, quotas et fonctionnalités

Source unique : `backend/apps/tenants/plans.py` (`PLAN_LIMITS`).

| Offre | Classes | Élèves | Espace parent | SMS par mois | Logo |
|---|---|---|---|---|---|
| `STARTER` | 6 | 200 | non | 0 | non |
| `STANDARD` | 15 | 600 | oui | 200 | oui |
| `PREMIUM` | illimité | illimité | oui | illimité | oui |

> **SCRUM-43** : le super administrateur prépare ses propres licences dans les paramètres ([contrat](api-contracts/licences.md)). Elles ne remplacent pas encore ce tableau, qui **reste appliqué**.

## Utilisation

- `ensure_quota(school, "classrooms" | "students", academic_year=None)` : à appeler **dans la transaction** de la création. Verrouille l'école, compte, puis lève `409 plan_quota_exceeded` si la limite est atteinte.
- `ensure_feature(school, "parent_space" | "logo")` : lève `403 plan_feature_unavailable`.

| Limite | Appliquée par |
|---|---|
| Classes | création d'une classe (`/api/academics/classrooms/`) |
| Espace parent | création d'un compte `PARENT`, passage d'un compte au rôle `PARENT` |
| Élèves | inscription ou réactivation d'un élève (`/api/students/`) |
| Logo, SMS | pas encore de module concerné |

## Hypothèses de comptage (à valider)

- **Classes** : celles de l'année scolaire visée, pas le total de toutes les années.
- **Élèves** : inscriptions de l'année visée, à défaut de l'année active. Un élève désactivé ne compte pas.
- **Offre abaissée** : toujours autorisée. Rien n'est supprimé et tout reste modifiable, mais l'école ne peut plus créer au-delà de la limite. Les comptes parents existants restent actifs.
