# Contrat d'API : un parent qui enseigne, deux espaces (`SCRUM-40`)

- **Statut** : écrans prêts avec les données simulées, backend prêt. Pas encore reliés.
- **Rôles autorisés** : `PARENT` et `TEACHER` uniquement (`403` pour les autres).
- S'ajoute à [`parent.md`](parent.md) et [`teacher-schools.md`](teacher-schools.md), sans changer leurs routes.

## 1. Règles

1. **Un seul compte** : une adresse, un mot de passe. Il réunit un espace parent, un espace enseignant, ou les deux.
2. **Un espace ouvert à la fois, et ses droits seulement.** Dans l'espace parent, aucune route d'enseignant ne répond, et inversement.
3. **Même école ou écoles différentes** : les deux cas sont possibles.
4. **Rien ne s'ouvre sans l'accord de la personne**, même dans une école où elle a déjà l'autre espace.
5. **Une école ne coupe que l'espace qu'elle a donné**, et seulement chez elle : retirer l'accès enseignant laisse l'accès parent.
6. **Aucune école n'apprend l'existence d'un compte ailleurs.** `POST /api/teachers/` et l'ajout d'un tuteur répondent la même chose, que l'adresse soit libre, déjà parent ou déjà enseignant.
7. La direction et la caisse gardent un compte à rôle unique.

## 2. Espace ouvert : en-tête `X-Space`

- Valeurs : `PARENT` ou `TEACHER`. Envoyé seulement par un compte qui a un choix à faire, et toujours avec `PUT /api/grades/grid/`.
- Il **choisit** parmi les espaces du compte, relus en base ; il n'en donne jamais un nouveau. Espace absent du compte : `403`.
- Sans l'en-tête : l'espace d'origine du compte s'il est encore ouvert, sinon l'autre.
- Ignoré pour la direction et la caisse, qui n'ont qu'un rôle, ainsi que par la déconnexion et le changement de mot de passe.
- **Notes saisies hors connexion** : elles partent avec `X-Space: TEACHER` et l'école de la grille, même si l'espace parent est ouvert à l'écran.

## 3. Connexion et `GET /api/auth/me/`

Deux champs de plus dans la réponse :

- `spaces` : espaces ouverts au compte, vide pour les autres rôles. Un compte sans aucune école garde l'espace de son rôle d'origine, vide.
- `pending_spaces` : espaces qu'une demande d'école, pas encore acceptée, ouvrirait.

`user.role`, `school` et `permissions` décrivent l'espace ouvert. La connexion ignore `X-Space` ; `me` en tient compte.

## 4. Routes

### 4.1 `GET /api/spaces/`

Ignore `X-Space` et `X-School-Id` : elle sert à choisir. Un espace que le compte n'a pas vaut `null`.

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
  "teacher": { "schools": ["École Les Palmiers", "Groupe scolaire Horizon"] },
  "requests": [
    {
      "id": "b7000000-0000-4000-8000-000000000001",
      "role": "TEACHER",
      "school_name": "École Les Lauriers",
      "student_names": [],
      "created_at": "2026-06-12T08:00:00Z"
    }
  ]
}
```

`student_names` : prénom et initiale des élèves, pour une demande faite à un parent ; vide sinon.

### 4.2 Répondre à une demande

Les routes existantes, `/api/teacher/school-requests/{id}/accept|refuse/` et `/api/parent/school-requests/{id}/accept|refuse/`, répondent **quel que soit l'espace ouvert**. La demande est peut-être la première de cet espace : la personne ne pourrait pas l'ouvrir pour y répondre.

## 5. Côté écran

- **Un seul espace et aucune demande pour l'autre** : rien ne change, aucune requête de plus.
- **Sinon** : page « Que voulez-vous ouvrir ? » après la connexion, puis deux onglets dans le menu. L'onglet fermé dit ce qui y attend : notifications non lues, ou notes à envoyer.
- Au retour dans l'espace enseignant, l'école ouverte plus tôt dans la session est retrouvée.
- Espace retiré pendant l'utilisation : l'autre s'ouvre.
- Le dernier espace ouvert est retenu **sur l'appareil** (IndexedDB), sans autre donnée.

## 6. Hors périmètre

Pas de fusion automatique des personnes qui ont déjà deux comptes : l'école remplace l'adresse sur l'une des fiches.
