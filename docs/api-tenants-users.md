# API — Écoles, comptes, invitations et mot de passe oublié (SCRUM-11)

Contrat d'origine : [`api-contracts/schools-users.md`](api-contracts/schools-users.md) ; différences : [`schools-users-ecarts.md`](api-contracts/schools-users-ecarts.md). Offres : [`plans.md`](plans.md).

## 1. Écoles (`SUPER_ADMIN`)

| Méthode et route | Effet |
|---|---|
| `GET /api/schools/` | Liste paginée. Filtres `is_active`, `plan` ; `search` (nom, ville) ; `ordering` : `name`, `city`, `created_at` |
| `POST /api/schools/` | Crée l'école et ses niveaux CP1 à CM2 ; avec `admin`, invite son premier administrateur. Tout ou rien |
| `GET`, `PATCH /api/schools/{id}/` | Détail, modification partielle |
| `POST /api/schools/{id}/activate/`, `deactivate/` | Change l'état |

- `admin` (facultatif) : `{ "email", "first_name", "last_name", "phone"? }`.
- `currency` : `XAF`, `XOF`, `CDF`, `GNF`, `EUR`, `USD`. `timezone` : identifiant IANA.
- Désactiver une école bloque ses utilisateurs dès la requête suivante et révoque leurs sessions. La réactiver ne rouvre pas les anciennes sessions.
- Pas de suppression (`405`).

## 2. Sa propre école (`school_settings`)

`GET` et `PATCH /api/school/` : la direction modifie `name`, `city`, `currency`, `timezone`. `plan` et `is_active` sont en lecture seule. Un `SUPER_ADMIN` doit envoyer `X-School-Id`.

## 3. Comptes (`school_settings`, niveau `A`)

| Méthode et route | Effet |
|---|---|
| `GET /api/users/` | Liste. Filtres `role`, `is_active` ; `search` ; `ordering` en liste blanche |
| `POST /api/users/` | Crée le compte sans mot de passe et envoie l'invitation. Direction ou caisse avec une adresse déjà connue : propose le poste, même réponse |
| `GET`, `PATCH /api/users/{id}/` | Détail, modification (`email` en lecture seule) |
| `POST /api/users/{id}/activate/`, `deactivate/` | Rouvre ou coupe tout ce que l'école a donné |
| `POST /api/users/{id}/roles/{role}/activate/`, `deactivate/` | Rouvre ou coupe un seul rôle |
| `POST /api/users/{id}/reset-password/` | Renvoie une invitation si le compte n'a jamais eu de mot de passe, sinon un lien de réinitialisation |

| Acteur | Rôles gérés |
|---|---|
| `SCHOOL_ADMIN` | `TEACHER`, `PARENT`, `CASHIER`, et ses propres nom et téléphone |
| `SUPER_ADMIN` | les mêmes et `SCHOOL_ADMIN` |

Personne ne crée de `SUPER_ADMIN` par l'API.

| Code | `code` | Cas |
|---|---|---|
| 403 | `role_not_allowed` | Rôle visé hors des droits de l'acteur |
| 403 | `plan_feature_unavailable` | Compte parent avec l'offre Starter |
| 409 | `cannot_deactivate_self` | Désactiver son propre compte |
| 409 | `cannot_change_own_role` | Changer son propre rôle |
| 409 | `last_school_admin` | Retirer le dernier administrateur actif de l'école |
| 409 | `role_linked_to_profile` | Changer le rôle d'un compte lié à une fiche ou qui a plusieurs accès |
| 409 | `account_inactive` | Envoyer un lien à un compte désactivé |

**Compte relié à plusieurs écoles** ([parent](api-parent.md#10-plusieurs-écoles), [enseignant](api-teachers-subjects.md#7-plusieurs-écoles)) : chaque école ne voit et ne change que ce qui la concerne. `is_active` est l'état **dans cette école** ; nom et téléphone sont ceux qu'elle a saisis si le compte vient d'ailleurs. Son rôle ne change plus (`409 role_linked_to_profile`).

**Personne à plusieurs rôles** ([`api-auth.md`](api-auth.md#en-tête-x-space)) :

- `roles` liste les rôles donnés par **cette** école, jamais ceux donnés ailleurs ; `role` est le premier ; `closed_roles`, ceux qu'elle a coupés. `is_active` est faux quand tous le sont.
- Couper un rôle ne touche ni aux autres, ni aux autres écoles, ni aux données. La session reste ouverte tant qu'il reste un accès ; le rôle coupé est refusé dès la requête suivante. Le rouvrir ne redemande pas l'accord.
- Rôle que cette école n'a pas donné : `404`.
- « Un administrateur ne modifie pas un autre administrateur » se juge au rôle **dans cette école**. Il peut couper les autres rôles d'un administrateur, et les siens hors direction. Le rôle de direction est réservé au `SUPER_ADMIN`.
- Le dernier administrateur se compte par accès accepté et ouvert : une proposition sans réponse ne compte pas.

**Poste proposé à un compte existant** : rien ne s'ouvre avant l'accord. La ligne, la réponse et le journal sont ceux d'un nouveau compte. `400` sur `email` si cette école a déjà donné ou proposé ce rôle, si l'adresse est celle d'un `SUPER_ADMIN`, ou pour un enseignant ou un parent, qui passent par leur fiche. Désactiver la ligne retire la proposition.

## 4. Liens par e-mail (routes publiques)

| Route | Corps | Limite |
|---|---|---|
| `POST /api/auth/password-reset/` | `email` | 5 par minute et par IP, 5 par heure et par adresse visée |
| `POST /api/auth/password-reset/confirm/` | `token`, `new_password`, `confirm_password` | 10 par minute et par IP |
| `POST /api/auth/invitation/accept/` | idem, invitations seulement | 10 par minute et par IP |

- Invitation : 72 h. Réinitialisation : 1 h. Les deux liens ouvrent `FRONTEND_BASE_URL/reset-password?token=...`.
- Un lien sert une fois : choisir un mot de passe annule tous les liens déjà envoyés, ferme toutes les sessions et lève un éventuel verrouillage.
- Lien invalide, expiré, déjà utilisé, ou compte désactivé : `400 invalid_or_expired_token`.

## 5. Configuration

`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `EMAIL_USE_SSL`, `DEFAULT_FROM_EMAIL`, `FRONTEND_BASE_URL`, `INVITATION_TIMEOUT_HOURS`, `PASSWORD_RESET_TIMEOUT_HOURS`.

- **Développement** : les e-mails s'affichent dans la console.
- **Production** : sans serveur SMTP configuré, **aucun e-mail ne part** et un évènement `background_task_failed` est journalisé. `FRONTEND_BASE_URL` vaut par défaut la première origine de `CORS_ALLOWED_ORIGINS`. L'envoi vers la console est refusé au démarrage.
- L'envoi se fait dans un fil séparé, sans file persistante ni nouvel essai : `invitation_sent: true` signifie « envoi lancé ». En cas d'échec, utiliser `reset-password/`.
