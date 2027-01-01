# Offres, quotas et fonctionnalités

Source unique : `backend/apps/tenants/plans.py` (`PLAN_LIMITS`).

| Offre | Classes | Élèves | Espace parent | Échanges avec les parents | Pointage et cartes à scanner | Contrôles automatiques | Paie à l'heure | SMS par mois | Logo |
|---|---|---|---|---|---|---|---|---|---|
| `STARTER` | 6 | 200 | oui | non | non | non | non | 0 | non |
| `STANDARD` | 15 | 600 | oui | oui | oui | non | non | 200 | oui |
| `PREMIUM` | illimité | illimité | oui | oui | oui | oui | oui | illimité | oui |

**Espace parent** : consulter l'emploi du temps, les notes et les paiements. **Échanges** : mots, demandes et notifications (`SCRUM-48`).

> **SCRUM-43** : le super administrateur prépare ses propres licences dans les paramètres ([contrat](api-contracts/licences.md)). Elles ne remplacent pas encore ce tableau, qui **reste appliqué**.

## Utilisation

- `ensure_quota(school, "classrooms" | "students", academic_year=None)` : à appeler **dans la transaction** de la création. Verrouille l'école, compte, puis lève `409 plan_quota_exceeded` si la limite est atteinte.
- `ensure_feature(school, "parent_space" | "parent_messages" | "logo" | "teacher_check_in" | "pupil_badges" | "automatic_checks" | "hourly_pay")` : lève `403 plan_feature_unavailable`.

| Limite | Appliquée par |
|---|---|
| Classes | création d'une classe (`/api/academics/classrooms/`) |
| Espace parent | création d'un compte `PARENT`, passage d'un compte au rôle `PARENT` (toutes les offres l'ont) |
| Échanges avec les parents | écrire ou publier un mot, écrire une demande, créer une notification |
| Élèves | inscription ou réactivation d'un élève (`/api/students/`) |
| Pointage des enseignants | activation du réglage, pointer, noter une arrivée, renouveler un QR. Si l'offre baisse, il s'arrête sans rien effacer |
| Cartes à scanner | QR imprimé, lecture des cartes à l'appel, remplacement d'une carte. Si l'offre baisse, l'appel se fait à la main, sans rien effacer |
| Alertes d'absence aux parents | comprises dans les échanges avec les parents |
| Contrôles automatiques | recherche des situations et liste « À vérifier ». Si l'offre baisse, ils s'arrêtent sans rien effacer |
| Paie à l'heure | heures des vacataires, retenues des permanents. Si l'offre baisse, le salaire se saisit à la main, sans rien effacer |
| Logo | envoi du logo (`/api/school-settings/images/`) |
| SMS | pas encore de module concerné |

## Hypothèses de comptage (à valider)

- **Classes** : celles de l'année scolaire visée, pas le total de toutes les années.
- **Élèves** : inscriptions de l'année visée, à défaut de l'année active. Un élève désactivé ne compte pas.
- **Offre abaissée** : toujours autorisée. Rien n'est supprimé et tout reste modifiable, mais l'école ne peut plus créer au-delà de la limite. Les comptes parents existants restent actifs.
