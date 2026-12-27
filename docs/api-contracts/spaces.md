# Contrat d'API : un compte par personne, plusieurs rôles (`SCRUM-40`, `SCRUM-41`)

- **Statut** : écrans prêts avec les données simulées. Backend prêt pour parent et enseignant (`SCRUM-40`) ; direction et caisse à faire (`SCRUM-41`), voir [`spaces-ecarts.md`](spaces-ecarts.md). Pas encore reliés.
- **Rôles autorisés** : tous sauf `SUPER_ADMIN` (`403`), qui garde un compte à part.
- S'ajoute à [`parent.md`](parent.md), [`teacher-schools.md`](teacher-schools.md) et [`schools-users.md`](schools-users.md).

## 1. Règles

1. **Un compte = une personne** : une adresse, un mot de passe. Ses accès sont des triplets personne, école, rôle : direction, caisse, enseignant, parent.
2. **Un poste ouvert à la fois, et ses droits seulement.** Un poste est un rôle de travail dans une école. L'espace parent réunit tous les enfants, toutes écoles comprises. Aucun rôle mixte.
3. **Rien ne s'ouvre sans l'accord de la personne**, même dans une école où elle a déjà un rôle.
4. **Une école ne retire que ce qu'elle a donné**, et garde toujours au moins un administrateur actif (`409 last_school_admin`, compté par accès).
5. **Aucune école n'apprend un rôle donné ailleurs**, ni l'existence d'un compte.
6. **Compte à un seul rôle : rien ne change.** Aucune page ni requête de plus.
7. **Personne n'encaisse à la caisse pour son propre enfant** : la direction le fait (§ 5).
8. **La direction qui enseigne peut valider ses propres notes** ; le journal le mentionne (§ 6).

## 2. Poste ouvert : en-têtes `X-Space` et `X-School-Id`

- `X-Space` : `SCHOOL_ADMIN`, `TEACHER`, `CASHIER` ou `PARENT`. Envoyé seulement par un compte qui a un choix à faire, et toujours avec `PUT /api/grades/grid/`.
- `X-School-Id` : l'école du poste. Absent dans l'espace parent. École où le compte n'a pas **ce rôle** : `404`, même s'il en a un autre dans cette école.
- Ils **choisissent** parmi les accès du compte, relus en base ; ils n'en donnent jamais. Rôle absent du compte : `403`.
- Sans `X-Space` : le rôle d'origine du compte s'il est encore ouvert, sinon un autre.
- Ignorés par la déconnexion et le changement de mot de passe.
- **Notes saisies hors connexion** : elles partent avec `X-Space: TEACHER` et l'école de la grille, quel que soit le poste ouvert à l'écran.

## 3. Connexion et `GET /api/auth/me/`

- `spaces` : rôles ouverts au compte, vide pour un `SUPER_ADMIN`.
- `pending_spaces` : rôles qu'une demande sans réponse ouvrirait. `SCHOOL_ADMIN` et `CASHIER` y figurent **même si le rôle est déjà ouvert ailleurs** : la page de choix est leur seul endroit pour répondre.
- `posts` : `role` et `school` (`id`, `name`, `currency`, `timezone`) de chaque poste.

`user.role`, `school` et `permissions` décrivent ce qui est ouvert. La connexion ignore `X-Space` ; `me` en tient compte.

## 4. Routes

### 4.1 `GET /api/spaces/`

Ignore `X-Space` et `X-School-Id` : elle sert à choisir. `parent` vaut `null` pour qui n'a pas d'enfant relié. `posts` remplace `teacher`.

```json
{
  "parent": {
    "children": [
      {
        "student_id": "88888888-0000-4000-8000-000000000001",
        "first_name": "Aline",
        "classroom_name": "CE1"
      }
    ],
    "unread_count": 2
  },
  "posts": [
    {
      "role": "TEACHER",
      "school": {
        "id": "11111111-1111-4111-8111-111111111101",
        "name": "École Les Palmiers",
        "currency": "XAF",
        "timezone": "Africa/Douala"
      },
      "classrooms": ["CM2 B"],
      "grades_to_enter": 12
    }
  ],
  "requests": [
    {
      "id": "b8000000-0000-4000-8000-000000000001",
      "role": "CASHIER",
      "school_name": "École Les Lauriers",
      "student_names": [],
      "created_at": "2026-06-13T08:00:00Z"
    }
  ]
}
```

- Ordre des postes : direction, enseignant, caisse, puis par école.
- `classrooms` et `grades_to_enter` (notes manquantes de la séquence en cours, dans ses matières) : enseignant seulement, sinon `[]` et `0`.
- `student_names` : prénom et initiale des élèves, pour une demande faite à un parent ; vide sinon.

### 4.2 Répondre à une demande

- Direction ou caisse : `POST /api/post-requests/{id}/accept/` et `POST /api/post-requests/{id}/refuse/`.
- Enseignant et parent : les routes existantes, `/api/teacher/school-requests/{id}/accept|refuse/` et `/api/parent/school-requests/{id}/accept|refuse/`.
- Toutes répondent **quel que soit le poste ouvert**. Demande d'une autre personne ou déjà traitée : `404`.

### 4.3 Proposer un poste : `POST /api/users/`

- `SCHOOL_ADMIN` ou `CASHIER` avec l'adresse d'un compte existant : la demande est créée, la réponse est **la même** que pour un nouveau compte (`201`, `invitation_sent: true`), avec le nom saisi par l'école. Le compte n'est pas modifié.
- `400` sur `email` seulement si **cette** école a déjà donné ou proposé ce rôle, ou pour un compte `SUPER_ADMIN`.
- Sans réponse, la proposition est une ligne ordinaire de `GET /api/users/`. La désactiver la retire.
- Droits inchangés : seul un `SUPER_ADMIN` donne le rôle `SCHOOL_ADMIN`.
- Enseignant et parent passent toujours par leur fiche.

### 4.4 Comptes vus par une école

- `roles` : les rôles donnés par cette école. `role` reste le premier. Le filtre `role` cherche dans `roles`.
- « Un administrateur ne modifie pas un autre administrateur » s'applique au rôle **dans cette école**, jamais à celui donné ailleurs.
- `closed_roles` : parmi `roles`, ceux que cette école a coupés. `is_active` est faux quand tous le sont.
- `POST /api/users/{id}/deactivate/` coupe tout ce que cette école a donné, et rien d'autre. `POST /api/users/{id}/activate/` rouvre tout.

### 4.5 Couper ou rouvrir un seul rôle

- `POST /api/users/{id}/roles/{role}/deactivate/` et `POST /api/users/{id}/roles/{role}/activate/`, sans corps. Réponse `200` : la ligne de `GET /api/users/` à jour.
- Les autres rôles ne changent pas, ni ceux des autres écoles. La personne reste connectée tant qu'il lui reste un accès ; le rôle coupé est refusé dès la requête suivante.
- Rouvrir un rôle ne redemande pas l'accord : la personne l'avait déjà donné. Rouvrir un rôle d'un compte entièrement coupé ne rouvre que celui-là.
- Rien n'est effacé : notes, paiements, affectations et liens avec les enfants restent.
- Rôle que cette école n'a pas donné : `404`, même s'il existe ailleurs.
- `SCHOOL_ADMIN` : réservé au `SUPER_ADMIN` (`403` sinon), et refusé pour le dernier administrateur actif (`409 last_school_admin`). La direction peut couper les autres rôles d'un administrateur.

## 5. Caisse : son propre enfant

- `GET /api/payments/students/{student_id}/status/` : un champ de plus, `reserved_to_direction`, vrai si le poste ouvert est la caisse et si l'élève est l'enfant de la personne dans cette école.
- `POST /api/payments/` dans ce cas : `403`, `code: own_child_payment`. À vérifier **avant** l'idempotence.
- L'annulation reste réservée à la direction. Consulter le dossier et les reçus reste permis.

## 6. Direction : ses propres notes

- `own_grades` dans `summary` et dans chaque matière de `/api/grades/workflow/` et de son détail : la personne enseigne dans cette classe.
- `own_grades` dans l'entrée `VALIDATED` de l'historique, enregistré à la validation : il ne change pas si l'enseignant change ensuite. À inscrire aussi au journal d'audit.

## 7. Côté écran

- Page « Que voulez-vous ouvrir ? » après la connexion ; adresse `/choose-post` ensuite.
- Deux onglets au plus, « Travail » et « Parent ». L'onglet fermé dit ce qui y attend.
- « Votre poste » dans le menu ; « Changer de poste » dès qu'il y en a deux. Changer de poste ramène à son accueil.
- Un enseignant de plusieurs écoles, sans autre rôle, garde les écrans de `SCRUM-39`.
- Poste retiré pendant l'utilisation : retour au choix, ou ouverture directe s'il ne reste qu'une possibilité.
- Page des utilisateurs : « Gérer les accès » remplace « Désactiver » pour une personne à qui l'école a donné plusieurs rôles.
- Le dernier espace et le dernier poste ouverts sont retenus **sur l'appareil** (IndexedDB), sans donnée d'élève.

## 8. Hors périmètre

- Pas de fusion automatique des personnes qui ont déjà deux comptes : l'école remplace l'adresse sur l'une des fiches.
