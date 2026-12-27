# Écarts entre le contrat `grade-workflow.md` et le backend (SCRUM-19)

| Sujet | Backend | Raison |
|---|---|---|
| Classe non affectée à l'enseignant | `404` (contrat : `403`) | Règle commune : hors de portée, une ressource n'existe pas |
| Enseignant affecté mais sans matière dans la classe | Consulte, ne soumet pas (`403`) | Demandé par la mission B4b |
| Code d'une étape interdite | `invalid_workflow_transition`, comme le contrat (mission B4b : `invalid_transition`) | C'est celui que l'interface traduit déjà |
| Renvoi | `/return/`, comme le contrat (mission B4b : `reopen`) | Idem |
| Validation et publication | Refusées aussi en `409 incomplete_grades` | Un élève ou une matière a pu s'ajouter depuis la soumission |
| Après un renvoi | `submitted_by_name` et `submitted_at` repassent à `null` | La séquence n'est plus soumise ; l'historique garde tout |
| Ex æquo | 1, 2, 2, 4 | Le contrat dit « dense » mais donne cet exemple |
| Séquence d'une autre année que la classe | `400` (simulation : `404`) | Même règle que la grille de saisie |

## Ajouts
- Liste : `all_sequences`.
- `GET /api/report-cards/` et `GET /api/report-cards/{id}/`.
- `grades-summary` : `average_is_provisional` passe à `false` une fois publié ; `rank` et `appreciation` sont remplis dès qu'il y a une moyenne.

## Ajout (SCRUM-47)
- `own_child` sur chaque classe et chaque matière : l'enseignant y note son propre enfant. C'est permis ; la direction le voit avant de valider.

## À faire côté frontend au moment du branchement
- Afficher `missing_items` aussi quand la validation ou la publication est refusée.
- La simulation recalcule encore les appréciations publiées quand le barème change ; le backend, non.
