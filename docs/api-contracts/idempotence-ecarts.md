# Écarts entre le contrat `idempotence.md` et le backend (SCRUM-27)

| Sujet | Backend | Raison |
|---|---|---|
| `Idempotency-Key` absent avec `detect_conflicts: true` | `400` | Un lot hors connexion peut partir deux fois ; le frontend envoie déjà la clé |
| Séquence verrouillée | `200` et une ligne `conflict` / `sequence_locked` par note, comme le contrat (le cahier de mission disait `409 grading_closed`) | Le contrat et l'interface utilisent déjà ce code |
| Année archivée ou non active | `409` pour tout le lot | Aucune ligne ne peut réussir ; prévu au § 4 du contrat |
| Élève retiré de la classe, ou en double | Ligne `error`, même si la séquence est verrouillée | Il n'y a pas de note à départager |

## Ajouts
- `code` sur les lignes `error`, et les champs habituels de la grille (`average`, `graded_count`, `class_average`…).
- En-têtes `Idempotency-Key` et `X-Request-ID` autorisés par CORS. **Sans le premier, le navigateur aurait bloqué les paiements, les salaires et les notes hors connexion** si l'API est sur un autre sous-domaine.

## À savoir côté frontend
- `server_updated_at` et `updated_at` sont à renvoyer **tels quels**, sans passer par un objet `Date` : JavaScript perd les microsecondes, et chaque note modifiée serait vue comme un conflit.
