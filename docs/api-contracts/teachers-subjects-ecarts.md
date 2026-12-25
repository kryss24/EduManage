# Écarts entre le contrat `teachers-subjects.md` et le backend (SCRUM-13)

## Réponses aux points à valider
1. `Teacher` porte sa propre adresse `email`. Le compte n'est créé que sur demande (`create_account`).
2. Pas de route de catalogue des matières : la liste proposée reste dans l'interface.
3. `teacher_has_subjects_in_classroom` est confirmé.

## Différences
| Sujet | Backend | Raison |
|---|---|---|
| Liste vue par un enseignant | Lui-même et les collègues de ses classes, pas toute l'école | Demandé par le prompt B2c |
| Classes et matières d'un collègue | Seulement celles partagées | Un enseignant ne voit pas les autres classes |
| Caissier | `403` sur `/api/teachers/` | Il lira les salaires par l'API de paie |
| `classroom_ids` | Ne touche que l'année active | Les données simulées effacent aussi les anciennes années |
| Erreurs de l'ajout groupé | `400 {"items": ["Ligne 3 : …"]}`, ou `409` avec « Ligne 3 : … » dans `detail` | Les données simulées ne disent pas quelle ligne est fautive |
| Nouvel enseignant désactivé | Classe ou matière refusée (`400`) | Éviter d'affecter une personne partie |

## Ajouts
- Enseignant : `account_is_active`, `create_account`, `deactivate_account`.
- Matière : `is_mine`, `GET /api/subjects/{id}/`.
- Maître d'une classe : `is_active`, et `POST /api/classrooms/{id}/teachers/{assignment_id}/replace/` pour remplacer un enseignant avec ses matières.
- Classe : `staffing`, `staffing_complete`.

## À faire côté frontend au moment du branchement
- Afficher les messages de `items` après un ajout groupé refusé.
- À la désactivation d'un enseignant qui a un compte, demander s'il faut aussi couper ce compte.
