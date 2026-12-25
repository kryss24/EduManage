# Contrat API — Demandes des parents

Un parent ouvre une demande ; lui et la direction échangent autant de messages que nécessaire. Elle n'est close que lorsque **les deux** l'ont marquée comme réglée. Le backend suit ce contrat (voir [`api-parent.md`](../api-parent.md#4-demandes-dassistance)).

## Routes

| Méthode et route | Rôle | Corps | Réponse |
|---|---|---|---|
| `GET /api/parent/support-requests/` | Parent | | `{ count, next, previous, results: Request[] }` |
| `POST /api/parent/support-requests/` | Parent | `{ student?, subject, description }` | `201 Thread` |
| `GET /api/parent/support-requests/{id}/` | Parent | | `Thread` |
| `POST /api/parent/support-requests/{id}/messages/` | Parent | `{ body, resolved? }` | `Thread` |
| `POST /api/parent/support-requests/{id}/resolve/` | Parent | | `Thread` |
| `GET /api/support-requests/` | Direction | | `{ count, next, previous, results: Request[] }` |
| `GET /api/support-requests/{id}/` | Direction | | `Thread` |
| `POST /api/support-requests/{id}/messages/` | Direction | `{ body, resolved? }` | `Thread` |
| `POST /api/support-requests/{id}/resolve/` | Direction | | `Thread` |

Liste de la direction : `status`, `student`, `parent`, `search` (objet, nom du parent), `ordering` (`created_at`, `updated_at`), `page`, `page_size`. Par défaut, la plus récemment modifiée d'abord.

## Objets

- `Request` : `id`, `student`, `student_name`, `subject`, `status`, `parent_satisfied_at`, `school_satisfied_at`, `last_message` (160 premiers caractères), `created_at`, `updated_at`. Pour la direction : `parent`, `parent_name`, `parent_phone` en plus.
- `Thread` : `Request` et `messages`, du plus ancien au plus récent : `id`, `from_school`, `body`, `created_at`. Pour la direction : `author_name` en plus.

## Règles

| Action | `status` ensuite | Accords |
|---|---|---|
| Message du parent | `WAITING_SCHOOL` | Celui de l'école est retiré ; celui du parent vaut `resolved` |
| Message de l'école | `WAITING_PARENT` | Celui du parent est retiré ; celui de l'école vaut `resolved` |
| Accord d'un seul | Au tour de l'autre | Le sien est daté |
| Accord du second | `RESOLVED` | Les deux sont datés |

## Limites et erreurs

- `subject` : 3 à 120 caractères ; `description` : 5 à 2 000 ; `body` : 1 à 2 000. Sinon `400`.
- `404` : demande d'un autre parent ou d'une autre école, ou élève qui n'est pas son enfant.
- `409 support_request_resolved` : la demande est réglée, plus rien ne change.
- `403 parent_messages_disabled` : l'école n'accepte pas de messages (le parent peut lire et donner son accord).
- `429` : cinq demandes et vingt messages par heure et par parent.
