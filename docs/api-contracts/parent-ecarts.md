# Écarts entre le contrat `parent.md` et le backend (SCRUM-21)

| Sujet | Backend | Raison |
|---|---|---|
| Statuts d'une demande | `OPEN`, `ANSWERED`, `CLOSED` (contrat : `OPEN`, `IN_PROGRESS`, `RESOLVED`) | Demandé par la mission B5c |
| `sequences` | Seulement les séquences publiées | Une séquence non publiée ne doit pas apparaître |
| `selected_sequence` sans publication | `null` (simulation : la première séquence) | Idem |
| `classroom`, `academic_year` d'un enfant non inscrit | `null` (simulation : `""`) | Un identifiant vide n'en est pas un |
| `class_size` sans publication | `0` | Comme la simulation |
| Listes des demandes et des notifications | Paginées, 20 par page | Taille bornée ; `results` ne change pas |
| Profil | Ne change pas la fiche tuteur (simulation : si) | Voir [`api-parent.md`](../api-parent.md#6-profil) |
| Offre sans espace parent | `403 plan_feature_unavailable` | Demandé par la mission B5c |

## Ajouts
- `GET /api/parent/children/{id}/tuition/`, `GET /api/parent/notifications/unread-count/`.
- `class_average` et `evolution` dans les résultats ; `link` et `read_at` sur une notification ; `replied_at` sur une demande.
- Côté école : `/api/support-requests/`, `…/reply/`, `…/close/`.

## À faire côté frontend au moment du branchement
- Traduire les nouveaux statuts des demandes.
- Quand `sequences` est vide, afficher « Aucun résultat publié pour l'instant » au lieu de citer une séquence.
- Interroger `unread-count/` toutes les 60 s, et non la liste entière.
- **Écran de la direction pour lire les demandes et y répondre** : il n'existe pas encore.
