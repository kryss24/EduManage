# Écarts entre le contrat `schools-users.md` et le backend (SCRUM-11)

## Réponses aux points à valider
1. Les routes `activate/`, `deactivate/` et `reset-password/` existent ; `PATCH is_active` a exactement le même effet.
2. Invitation : **72 h** (contrat : 48 h proposées). Réinitialisation : 1 h.
3. L'adresse e-mail d'un compte existant reste en lecture seule, y compris pour un `SUPER_ADMIN`.

## Différences
| Sujet | Backend | Raison |
|---|---|---|
| Devise | Liste fermée : `XAF`, `XOF`, `CDF`, `GNF`, `EUR`, `USD` | Éviter une devise inexistante |
| Rôle `SUPER_ADMIN` demandé | Toujours `403 role_not_allowed` | Le contrat laissait 400 ou 403 |
| Compte `PARENT` avec l'offre Starter | `403 plan_feature_unavailable` | Règle des offres, absente du contrat |
| `invitation_sent` | Signifie « envoi lancé », pas « reçu » | L'envoi est hors requête |

## Ajouts
- `POST /api/schools/` accepte `admin` pour inviter le premier administrateur.
- `GET` et `PATCH /api/school/` : la direction gère sa propre école.
- `POST /api/auth/invitation/accept/` : n'accepte que les invitations. La page actuelle `/reset-password` fonctionne sans changement, car `password-reset/confirm/` accepte les deux types de lien.
- Codes `cannot_change_own_role`, `last_school_admin`, `role_linked_to_profile`, `account_inactive`, `plan_quota_exceeded` (création d'une classe).

## À faire côté frontend au moment du branchement
- Afficher le `detail` des nouveaux codes 403 et 409.
- Proposer les champs du premier administrateur dans la création d'une école.
