# Contrat d'API — Écoles, utilisateurs et réinitialisation de mot de passe (`SCRUM-12`)

- **Statut** : `partiellement implémenté` (SCRUM-11) — voir [les écarts](schools-users-ecarts.md) et [la documentation de l'API](../api-tenants-users.md)
- **Sprint frontend** : F2 (`SCRUM-12`)
- **Modules couverts** :
  - Gestion des écoles (`tenants`) — réservé `SUPER_ADMIN`
  - Gestion des utilisateurs d'une école (`school_settings`) — `SUPER_ADMIN` et `SCHOOL_ADMIN`
  - Mot de passe oublié et confirmation (`public` / `auth`)

---

## 1. Conventions générales

- Pagination DRF standard : `{ "count": number, "next": string | null, "previous": string | null, "results": T[] }`
- Erreurs :
  - `400 Bad Request` : `{ "<field>": ["message..."] }` ou `{ "detail": "...", "code"?: "..." }`
  - `401 Unauthorized` : `{ "detail": "Authentification invalide." }`
  - `403 Forbidden` : `{ "detail": "Vous n'avez pas la permission d'effectuer cette action." }`
  - `404 Not Found` : ressource inexistante **ou appartenant à une autre école** (isolation multi-tenant stricte)
  - `409 Conflict` : `{ "detail": "...", "code": "<conflict_code>" }`

---

## 2. Écoles (`/api/schools/`)

### 2.1 Droits et périmètre
- Fonctionnalité : `tenants` (niveau `A` requis).
- Rôles autorisés : **`SUPER_ADMIN` uniquement** (`403` pour tous les autres rôles).
- Endpoint global plateforme : **ne nécessite pas** l'en-tête `X-School-Id`.

### 2.2 Modèle `SchoolDTO`
```json
{
  "id": "11111111-1111-4111-8111-111111111101",
  "name": "[DEMO] École Les Palmiers",
  "city": "Douala",
  "plan": "STANDARD",
  "currency": "XAF",
  "timezone": "Africa/Douala",
  "is_active": true,
  "created_at": "2025-08-15T09:00:00Z",
  "updated_at": "2025-08-15T09:00:00Z"
}
```
- `plan` : `"STARTER" | "STANDARD" | "PREMIUM"`
- `currency` : code ISO-4217 sur 3 caractères (ex. `"XAF"`)
- `timezone` : identifiant IANA (ex. `"Africa/Douala"`)

### 2.3 Endpoints

#### `GET /api/schools/`
- **Query params (liste blanche)** :
  - `page`, `page_size` (défaut `20`, max `100`)
  - `search` : recherche insensible à la casse sur `name`, `city`
  - `is_active` : `true` | `false`
  - `plan` : `STARTER` | `STANDARD` | `PREMIUM`
  - `ordering` : `name` | `-name` | `city` | `-city` | `created_at` | `-created_at` (défaut `name`)
- **Réponse `200 OK`** : `PaginatedResponse<SchoolDTO>`

#### `POST /api/schools/`
- **Corps** :
```json
{
  "name": "École Bilingue La Réussite",
  "city": "Bafoussam",
  "plan": "STANDARD",
  "currency": "XAF",
  "timezone": "Africa/Douala",
  "is_active": true
}
```
- **Validations** :
  - `name` obligatoire, non vide, max 200 caractères, unicité recommandée (insensible à la casse → `400` sur `name` ou `409` `school_name_taken`).
  - `city` obligatoire, non vide, max 100 caractères.
  - `plan` dans `["STARTER", "STANDARD", "PREMIUM"]` (défaut `"STARTER"`).
  - `currency` 3 lettres majuscules (défaut `"XAF"`).
  - `timezone` fuseau IANA valide (défaut `"Africa/Douala"`).
- **Réponse `201 Created`** : `SchoolDTO`

#### `GET /api/schools/{id}/`
- **Réponse `200 OK`** : `SchoolDTO`

#### `PATCH /api/schools/{id}/`
- **Corps** (partiel) : `name?`, `city?`, `plan?`, `currency?`, `timezone?`, `is_active?`
- **Réponse `200 OK`** : `SchoolDTO`

#### `POST /api/schools/{id}/activate/` et `POST /api/schools/{id}/deactivate/`
- Active ou désactive l'école.
- Lorsqu'une école est désactivée (`is_active: false`), la permission serveur `SchoolIsActive` bloque immédiatement ses utilisateurs (sans fuite d'information à la connexion).
- **Réponse `200 OK`** : `SchoolDTO`

---

## 3. Utilisateurs d'une école (`/api/users/`)

### 3.1 Droits et isolation multi-tenant
- Fonctionnalité : `school_settings` (niveau `A` requis).
- Rôles autorisés : `SUPER_ADMIN` (avec `X-School-Id` obligatoire, `400` si absent) et `SCHOOL_ADMIN` (scopé sur son propre `request.user.school`).
- Un utilisateur d'une autre école renvoie toujours **`404`**.

### 3.2 Matrice des rôles créables / modifiables

| Rôle acteur | Rôles cibles autorisés à la création / modification |
|---|---|
| `SCHOOL_ADMIN` | `TEACHER`, `PARENT`, `CASHIER` (`403` si tentative sur `SCHOOL_ADMIN` ou `SUPER_ADMIN`) |
| `SUPER_ADMIN` | `SCHOOL_ADMIN`, `TEACHER`, `PARENT`, `CASHIER` (`400`/`403` si tentative sur `SUPER_ADMIN`) |

### 3.3 Modèle `SchoolUserDTO`
```json
{
  "id": "10000000-0000-4000-8000-000000000002",
  "email": "admin@ecole-demo-a.test",
  "first_name": "Paul",
  "last_name": "Mbarga",
  "phone": "+237 670000002",
  "role": "SCHOOL_ADMIN",
  "school": "11111111-1111-4111-8111-111111111101",
  "is_active": true,
  "date_joined": "2025-08-15T09:00:00Z"
}
```
> Aucun mot de passe (ni hash, ni mot de passe temporaire) n'est jamais renvoyé dans une réponse API.

### 3.4 Endpoints

#### `GET /api/users/`
- **Query params (liste blanche)** :
  - `page`, `page_size`
  - `role` : `SCHOOL_ADMIN` | `TEACHER` | `PARENT` | `CASHIER`
  - `is_active` : `true` | `false`
  - `search` : recherche sur `first_name`, `last_name`, `email`
  - `ordering` : `last_name` | `-last_name` | `first_name` | `-first_name` | `role` | `-role` | `is_active` | `-is_active` | `date_joined` | `-date_joined` (défaut `last_name`)
- **Réponse `200 OK`** : `PaginatedResponse<SchoolUserDTO>`

#### `POST /api/users/`
- **Corps** :
```json
{
  "email": "nouveau.caissier@ecole-demo-a.test",
  "first_name": "Marc",
  "last_name": "Ondoa",
  "phone": "+237 677112233",
  "role": "CASHIER"
}
```
- **Comportement serveur** :
  - Crée le compte rattaché à l'école cible avec `is_active: true` et un mot de passe inutilisable (`set_unusable_password()`).
  - Génère un jeton d'invitation à durée limitée (ex. 48 h) et envoie un **lien d'invitation** par e-mail.
  - Aucun mot de passe n'est saisi par l'administrateur ni affiché à l'écran.
- **Erreurs** :
  - `400` sur `email` si format invalide ou déjà utilisé (unicité insensible à la casse).
  - `400` sur `phone` si non conforme à `^\+?[0-9 ]{8,15}$`.
  - `403` si le rôle demandé dépasse les droits du créateur.
- **Réponse `201 Created`** : `SchoolUserDTO & { invitation_sent: true }`

#### `PATCH /api/users/{id}/`
- **Corps** (partiel) : `first_name?`, `last_name?`, `phone?`, `role?`, `is_active?` (`email` immuable ou validation dédiée ; pour F2, `email` est traité en lecture seule).
- **Règles** :
  - Un utilisateur ne peut pas se désactiver lui-même (`409` `code: "cannot_deactivate_self"`).
  - Un `SCHOOL_ADMIN` ne peut modifier ni promouvoir un autre `SCHOOL_ADMIN` (`403`).
- **Réponse `200 OK`** : `SchoolUserDTO`

#### `POST /api/users/{id}/deactivate/` et `POST /api/users/{id}/activate/`
- **Erreurs** : `409` `code: "cannot_deactivate_self"` si `id === request.user.id` lors d'une désactivation.
- **Réponse `200 OK`** : `SchoolUserDTO`

#### `POST /api/users/{id}/reset-password/`
- Envoie un nouveau lien de réinitialisation par e-mail à l'utilisateur cible (même format de jeton que le flux « Mot de passe oublié »).
- **Réponse `200 OK`** :
```json
{
  "detail": "Un lien de réinitialisation a été envoyé à l'adresse e-mail du compte."
}
```

---

## 4. Mot de passe oublié (`/api/auth/password-reset/`)

Endpoints **publics** (`AllowAny`), soumis à un throttling strict (`30/min/IP`, `5/heure` par adresse visée → `429`).

### 4.1 `POST /api/auth/password-reset/`
- **Corps** :
```json
{
  "email": "utilisateur@ecole-demo-a.test"
}
```
- **Validation** : format d'e-mail valide uniquement (`400` sur `email` si syntaxe invalide).
- **Sécurité anti-énumération (OBLIGATOIRE)** :
  - Que l'adresse existe, n'existe pas, ou appartienne à un compte / une école désactivé(e), le serveur répond **toujours** `200 OK` avec le **même message et le même délai approximatif** :
```json
{
  "detail": "Si un compte actif correspond à cette adresse e-mail, un lien de réinitialisation vient d'être envoyé."
}
```

### 4.2 `POST /api/auth/password-reset/confirm/`
- **Corps** :
```json
{
  "token": "uidb64-token-hmac",
  "new_password": "NouveauMotDePasse2026!",
  "confirm_password": "NouveauMotDePasse2026!"
}
```
- **Validations** :
  - `confirm_password` doit égaler `new_password` (`400` sur `confirm_password`).
  - `new_password` doit respecter la politique de sécurité Django (≥ 12 caractères, pas uniquement numérique, non courant, non similaire aux attributs du compte → `400` sur `new_password`).
  - `token` expiré, déjà utilisé ou invalide → `400` `{ "detail": "Ce lien de réinitialisation est invalide ou a expiré.", "code": "invalid_or_expired_token" }`.
- **Effet** : met à jour le hash (Argon2) et invalide le jeton à usage unique ainsi que les refresh tokens existants.
- **Réponse `200 OK`** :
```json
{
  "detail": "Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter."
}
```

---

## 5. Points à faire valider par le backend
1. Confirmation des routes dédiées `POST /api/schools/{id}/activate|deactivate/` et `POST /api/users/{id}/activate|deactivate|reset-password/` par rapport à un simple `PATCH`.
2. Durée de validité exacte du lien d'invitation (proposé : 48 h) vs lien « mot de passe oublié » (proposé : 1 h).
3. Possibilité pour `SUPER_ADMIN` de modifier l'e-mail d'un utilisateur existant ou maintien en lecture seule.
