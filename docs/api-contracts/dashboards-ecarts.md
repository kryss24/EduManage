# Écarts entre le contrat `dashboards.md` et le backend (SCRUM-24)

| Sujet | Backend | Raison |
|---|---|---|
| École sans année scolaire | `200`, `academic_year: null`, listes vides | Une école neuve doit pouvoir ouvrir sa page d'accueil |
| Élèves comptés | Élèves actifs | Mêmes effectifs que les autres écrans |
| `total_expected` | Un élève parti n'est compté que pour ce qu'il a versé | Mêmes chiffres que `/api/reports/recovery/` |
| `cash_flow` | Tous les paiements du mois, y compris ceux d'une autre année scolaire | C'est l'argent réellement encaissé ; mêmes chiffres que `/api/reports/balance/` |
| `expected_count` d'une séquence publiée | Nombre d'élèves notés à la publication | Un élève arrivé ensuite ferait croire à une note manquante |
| Activités du super administrateur | Absentes | Demandé par le ticket |

## Ajouts
- `level_averages`, `tuition.today_collected`, `entry_status` par matière.
- `GET /api/dashboards/activities/`, paginé ; `recent_activities` en donne les 8 premières.

## À faire côté frontend au moment du branchement
- Accepter `academic_year: null` sur le tableau de bord de la direction.

## Vue globale du super administrateur (SCRUM-47)

| Sujet | Backend | Raison |
|---|---|---|
| Une « action » | Une demande au serveur, hors photos et compteur de notifications | Compter sans noter ce que la personne a fait |
| `response_ms` | Borne supérieure d'une tranche (100, 200, … 10 000 ms) | Des compteurs, pas une ligne par demande |
| `last_activity_at` | Heure exacte pour une écriture ou une connexion, sinon le jour (minuit) | La mesure ne garde que le jour |
| Étape `parent` | Première connexion d'un compte relié à l'école comme parent | Lue dans le journal d'audit |
| Durée de conservation | 100 jours, puis `delete_old_usage` | Douze semaines suffisent à l'écran |
