# Écarts entre le contrat `fees.md` et le backend (SCRUM-14)

| Sujet | Backend | Raison |
|---|---|---|
| Parent | Lit la pension des classes de ses enfants (contrat : `403`) | Il doit connaître les montants et les échéances |
| Total à 0 | Refusé (`400`) | Une classe sans pension reste non configurée |
| Échéances | Dans l'année scolaire et croissantes | Le contrat et les données simulées ne le vérifient pas |
| Nombre de tranches | 12 au plus | Limite de sécurité |
| Copie vers une autre année | Acceptée, échéances décalées (contrat : même année) | Reconduire la pension d'une année à l'autre |
| `students_count` | Élèves actifs seulement | Même règle que les classes |

## Ajouts
- `students_count` et `expected_total` dans une pension, absents pour un parent.
- `GET /api/fees/configs/{id}/`.

## À faire côté frontend au moment du branchement
- Afficher les messages de `installments` (plusieurs erreurs possibles à la fois).
- Refuser un total à 0 dans le formulaire et dans l'import Excel.
