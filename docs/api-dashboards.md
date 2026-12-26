# API des tableaux de bord (SCRUM-24)

Lecture seule, aucune table nouvelle. Contrat : [`api-contracts/dashboards.md`](api-contracts/dashboards.md), écarts : [`api-contracts/dashboards-ecarts.md`](api-contracts/dashboards-ecarts.md). Code : `backend/apps/dashboards/`.

## 1. Routes et droits

| Route | Rôle | Contenu |
|---|---|---|
| `GET /api/dashboards/admin/?academic_year=` | Direction ; super administrateur avec `X-School-Id` | Synthèse de l'année demandée, sinon de l'année active |
| `GET /api/dashboards/activities/` | Idem | Fil d'activités, 20 par page (`page`, `page_size` ≤ 100) |
| `GET /api/dashboards/teacher/` | Enseignant | Ses classes et ses matières, année active |

Tout autre rôle reçoit `403`. Une année d'une autre école donne `404`. Une année archivée se consulte comme une autre. Sans aucune année, la réponse est `200` avec des listes vides et `academic_year: null`.

## 2. Indicateurs de la direction

| Champ | Définition |
|---|---|
| `students_count`, `girls_count`, `boys_count` | Élèves **actifs** inscrits dans l'année |
| `teachers_count` | Enseignants actifs aujourd'hui, quelle que soit l'année demandée |
| `school_average` | Moyenne simple de **tous les bulletins publiés** de l'année. Celle de la dernière séquence publiée est le dernier point de `evolution` |
| `evolution` | Même calcul, séquence par séquence ; une séquence sans classe publiée est absente |
| `headcounts` | Par classe, dans l'ordre des niveaux, classes vides comprises |
| `level_averages` | Même calcul, par niveau ; un niveau sans classe est absent |
| `average_distribution` | Élèves par tranche de moyenne annuelle (moyenne de leurs bulletins, **arrondie avant** d'être classée) |
| `grade_progress` | Statut de chaque séquence, pour les classes qui ont des élèves ; `EMPTY` : ouverte et sans note |
| `tuition` | Calcul de `GET /api/reports/recovery/` (`apps.finance.recovery`), jamais refait ici |
| `tuition.today_collected` | Caisse du jour, toutes années réunies, comme `/api/payments/summary/` |
| `cash_flow` | Mois civils entiers de l'année scolaire, selon la date de paiement ; calcul de `/api/reports/balance/` |

Les moyennes viennent des **bulletins figés** : une note, un coefficient ou un départ d'élève après la publication n'y change rien. Calculs en `Decimal`, arrondis à deux décimales, 5 vers le haut ; montants en entiers.

## 3. Fil d'activités

Tiré du journal d'audit de l'école, sans dépendre de l'année choisie. `label` est écrit par le serveur d'après la liste blanche `LABELS` (`apps/dashboards/api/activities.py`).

- **Une action absente de cette liste n'apparaît pas** : après avoir ajouté une action auditée, lui écrire un libellé si elle doit se voir.
- Jamais de nom d'élève, de montant, d'adresse IP ni de contenu de `metadata`. Seuls le nom de la classe et le numéro de séquence sont ajoutés, pour les notes et les paiements.
- Exclus : connexions, mots de passe, verrouillages, modifications de compte, téléchargements, et tout ce que fait le super administrateur. Une entrée sans auteur est exclue aussi, faute de pouvoir le vérifier.

## 4. Tableau de bord de l'enseignant

- La séquence est la dernière commencée, comme dans `/api/grades/subject-statuses/`, dont viennent aussi `entered_count`, `expected_count` et `entry_status`.
- Seules les matières qui lui sont confiées paraissent. Une classe où il est affecté sans matière est listée avec `subjects: []`.
- `evolution` : moyenne simple de la matière, pour les séquences où tous les élèves actifs sont notés ; une séquence publiée garde la moyenne de ses bulletins.

## 5. Performance

Cible : moins de 500 ms avec 600 élèves, 15 classes, 20 matières et 6 séquences (72 000 notes). `tests/dashboards/test_performance.py` le vérifie (marqueur `performance`) et borne le nombre de requêtes, qui ne dépend pas de la taille de l'école.

Mesures en local (machine de développement, PostgreSQL 18) : environ 200 ms et 21 requêtes pour la direction, 110 ms et 16 requêtes pour l'enseignant. La requête la plus lourde cherche les séquences qui ont au moins une note (77 ms pour 72 000 notes). `EXPLAIN` : les notes et bulletins d'une matière passent par leurs index ; le parcours complet de `grades_grade` est normal quand toute la table appartient à la même année.

Aucun cache : il n'est pas nécessaire, et les chiffres restent toujours à jour.
