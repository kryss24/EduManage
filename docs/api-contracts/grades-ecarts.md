# Écarts entre le contrat `grades.md` et le backend (SCRUM-16)

| Sujet | Backend | Raison |
|---|---|---|
| Moyenne d'un élève sans filtre `sequence` | Moyenne annuelle : moyenne de ses séquences (contrat : toutes ses notes mélangées) | Règle de calcul de l'école ; sinon une séquence avec plus de notes pèse davantage |
| Élèves désactivés | Hors grille, effectifs et moyennes de classe | Même règle que les classes ; sinon la grille ne serait jamais complète |
| Classe d'un collègue | `404` (contrat : `403` dans la simulation) | Règle commune : hors de portée, une ressource n'existe pas |
| Année ni active ni archivée | Lecture seule, `409 year_not_active` | Seule l'année en cours se note |
| Matières listées | Celles de l'année de la séquence | La simulation mélange les années |
| Précision des notes | `grade_step` de l'école (contrat : 0,25) | Réglage de l'établissement |

## Ajouts
- Grille : `average` par élève, `grade_step`, `lock_reason`.
- Enregistrement : `average` et `updated_at` par ligne acceptée, `code` par ligne refusée.

## Pas encore disponible
- `rank` et `appreciation` valent `null`, `workflow_status` vaut toujours `OPEN` (B4b).
- `Idempotency-Key` est ignoré (B7). Renvoyer la même grille reste sans effet, sauf si une note a changé entre-temps.
- `detect_conflicts: true` est **refusé** (`400`) jusqu'à B7 : l'ignorer écraserait des notes plus récentes. La saisie hors connexion ne pourra donc être branchée qu'après B7 ; d'ici là, ses notes restent sur l'appareil.

## À faire côté frontend au moment du branchement
- Mettre à jour les moyennes affichées avec celles de la réponse.
- Ne pas envoyer de grille quand `can_edit` vaut `false`, et afficher `lock_reason`.
