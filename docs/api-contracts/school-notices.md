# Contrat — Mots aux parents

- **Statut** : implémenté (`SCRUM-21`), voir [`school-notices-ecarts.md`](school-notices-ecarts.md).
- **But** : l'enseignant écrit aux parents d'une de ses classes ou d'un seul élève. **Aucun de ses mots n'atteint un parent sans l'accord de la direction.** La direction publie les siens directement.

## 1. Routes

Droit utilisé : `communications` (direction A, enseignant E, parent L, caissier aucun).

| Route | Qui | Effet |
|---|---|---|
| `GET /api/school-notices/` | Direction | Tous les mots de l'école |
| | Enseignant | Seulement les siens |
| | Parent | Seulement les mots publiés, non expirés, pour toute l'école, la classe actuelle d'un de ses enfants ou un de ses enfants |
| `POST /api/school-notices/` | E | `201`. Statut fixé par le rôle : `PENDING` (enseignant), `PUBLISHED` (direction) |
| `PATCH /api/school-notices/{id}/` | E | Direction : tout mot, statut inchangé. Enseignant : les siens non publiés ; le mot repasse en `PENDING` |
| `DELETE /api/school-notices/{id}/` | E | `204`. Enseignant : les siens non publiés |
| `POST /api/school-notices/{id}/publish/` | A | `{ "updated_at": "..." }` → `PUBLISHED` |
| `POST /api/school-notices/{id}/reject/` | A | `{ "updated_at": "...", "reason": "..." }` → `REJECTED` |

Les listes renvoient `200 { "results": [...] }`, du plus récent au plus ancien (`published_at`, sinon `created_at`).

## 2. Objet

```json
{
  "id": "b4000000-0000-4000-8000-000000000004",
  "message": "Votre enfant est venu ce matin sans son livre.",
  "classroom": "uuid",
  "classroom_name": "CP1",
  "student": "uuid",
  "student_name": "Grace Kamga",
  "visible_until": null,
  "is_expired": false,
  "status": "PENDING",
  "author_name": "Carine Fotso",
  "rejection_reason": null,
  "recipients_count": 1,
  "created_at": "2026-06-09T12:15:00Z",
  "updated_at": "2026-06-09T12:15:00Z",
  "published_at": null
}
```

- Modifiables : `message` (1 à 300 caractères), `classroom`, `student`, `visible_until` (dernier jour inclus, fuseau de l'école).
- `classroom: null` : toute l'école, réservé à la direction. `student` exige sa classe actuelle dans `classroom`.
- `author_name` : l'enseignant auteur, `null` pour la direction.
- `recipients_count` : parents destinataires ayant un compte. `null` pour un parent, comme `rejection_reason`.

## 3. Règles de sécurité

- `status` envoyé par le client est ignoré.
- Un enseignant ne vise que ses classes et leurs élèves (`400` sinon). Le mot d'un autre auteur ou d'une autre école : `404`.
- Le filtrage pour les parents se fait **côté serveur** : un mot sur un enfant n'est jamais envoyé aux autres familles.
- `publish` et `reject` comparent `updated_at` : `409` si le mot a changé depuis sa lecture, pour que la direction ne publie jamais un texte qu'elle n'a pas relu. `409` aussi si le mot est déjà publié.
- `PATCH` ou `DELETE` d'un enseignant sur un mot publié : `409`.
- `publish` d'un mot dont le dernier jour est passé : `400`.
- `reason` : obligatoire, 200 caractères au plus.
- Création, modification, publication, refus et suppression sont journalisés (`record_audit`).
- Suppression d'une classe : ses mots sont supprimés avec elle.
