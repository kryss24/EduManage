# Écarts entre le contrat `parent.md` et le backend (SCRUM-21, SCRUM-38)

| Sujet | Backend | Raison |
|---|---|---|
| `sequences` | Seulement les séquences publiées | Une séquence non publiée ne doit pas apparaître |
| `selected_sequence` sans publication | `null` (simulation : la première séquence) | Idem |
| `classroom`, `academic_year` d'un enfant non inscrit | `null` (simulation : `""`) | Un identifiant vide n'en est pas un |
| `class_size` sans publication | `0` | Comme la simulation |
| Listes des demandes et des notifications | Paginées, 20 par page | Taille bornée ; `results` ne change pas |
| Profil | Ne change la fiche tuteur d'aucune école (simulation : de toutes) | Voir [`api-parent.md`](../api-parent.md#6-profil) |
| Offre sans espace parent | `403 plan_feature_unavailable` | Demandé par la mission B5c |
| Refus d'une école | L'école voit sa fiche redevenir sans compte | Elle doit pouvoir corriger une adresse saisie par erreur |
| Parent sans école active | Peut se connecter pour répondre à une demande ; `school` vaut `null` | Sinon il ne pourrait jamais accepter |

## Ajouts
- `GET /api/parent/children/{id}/tuition/`, `GET /api/parent/notifications/unread-count/`.
- `class_average` et `evolution` dans les résultats ; `link` et `read_at` sur une notification.

## À faire côté frontend au moment du branchement
- Routes partagées : envoyer `X-School-Id` (l'école de l'enfant). Prévoir `school: null` après la connexion.
- Quand `sequences` est vide, afficher « Aucun résultat publié pour l'instant » au lieu de citer une séquence.
- Interroger `unread-count/` toutes les 60 s, et non la liste entière.
- Demandes : `parent` et `last_message` sont prêts ; ajouter la page suivante des listes.
