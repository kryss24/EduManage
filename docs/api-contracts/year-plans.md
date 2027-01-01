# Contrat — Nouvelle année scolaire et passage des élèves

- **Statut** : backend et écrans livrés (`SCRUM-54`).
- **But** : préparer l'année suivante en répondant à des questions, puis faire passer les élèves.
- **Droits** : direction seulement (`classrooms`, niveau A).

Rien n'est créé avant `create/` : ni année, ni classe, ni inscription. Une seule préparation à la fois par école.

## 1. Routes

| Route | Effet |
|---|---|
| `GET /api/year-plans/` | `{ results: [{ id, label, source_year, year, step, waiting_count, created_at, updated_at }], years: [{ year, students_count }] }`. `year: null` : préparation en cours. `waiting_count` : élèves pas encore réinscrits |
| `POST /api/year-plans/` | Commence, avec les réponses conseillées. Avec `{ year }` : passage vers une année créée sans l'assistant. `201` |
| `GET /api/year-plans/{id}/` | Réponses, et ce qu'il faut pour les afficher : niveaux, enseignants, classes de l'année de départ, impayés, compte des décisions, `blockers` |
| `PATCH /api/year-plans/{id}/` avec `{ step?, answers }` | Enregistre une partie des réponses, même incomplètes |
| `DELETE /api/year-plans/{id}/` | Abandonne. `204` |
| `POST /api/year-plans/{id}/create/` | Crée tout, ou rien. `201` avec `{ year, label, is_active, skipped_lessons }` |
| `GET /api/year-plans/{id}/pupils/?classroom=` | Une classe de départ : moyenne, reste à payer, décision et classe de chaque élève |
| `PUT /api/year-plans/{id}/pupils/{élève}/` avec `{ outcome, target, reason }` | Décide pour un élève. `204` |
| `DELETE /api/year-plans/{id}/pupils/{élève}/` | Revient à la décision proposée. `204` |
| `POST /api/year-plans/{id}/enroll/` | Année créée : réinscrit les élèves décidés depuis. Sans risque à relancer |
| `GET /api/vacant-posts/?academic_year=` | Postes à pourvoir, avec le nombre de matières et de cours qui attendent |
| `PUT /api/academics/years/{id}/debts/` avec `{ waived }` | Ne plus réclamer les impayés d'une année passée, ou y revenir |

## 2. Réponses (`answers`)

| Étape | Champs |
|---|---|
| 1. Année | `label`, `start_date`, `end_date`, `keep_sequences`, `sequences` |
| 2. Classes | `keep_classes`, `classes` (`key`, `source`, `name`, `level`, `capacity`, `kept`), `keep_subjects` |
| 3. Enseignants | `keep_teachers`, `posts` (`classroom` = `key`, `section`, `teacher`), `keep_timetable` |
| 4. Pension | `fees` (`SAME`, `RAISE`, `LATER`), `raise_value`, `raise_unit`, `fee_amounts` (montants changés à la main), `shift_due_dates`, `due_dates`, `keep_debts` |
| 5. Élèves | `promotion` (`NOW`, `LATER`), `pass_average`, `below`, `spread` (`GROUPS`, `BALANCE`, `MANUAL`), `last_level`, `unpaid` |
| 6. Mise en route | `activate` |

Une classe ajoutée a `source: null` et une `key` choisie par l'interface. Une fois l'année créée, seules les règles de l'étape 5 changent encore.

`blockers` : `[{ step, message }]`, ce qui empêche la création. Classe trop petite, dates qui se chevauchent, deux classes du même nom…

## 3. Passage des élèves

- Moyenne annuelle = moyenne des six séquences publiées. S'il en manque une : `UNDECIDED`.
- `ADMITTED` : niveau suivant. `REPEATS` : même classe. `LEAVES` : aucune inscription, le dossier reste. `UNDECIDED` : pas réinscrit.
- Groupes gardés : « CP1 A » va en « CP2 A ». Sans classe du même groupe, la direction choisit.
- Admettre un élève sous la moyenne demande un `reason`. Il n'est pas montré au parent.
- Un élève déjà inscrit dans la nouvelle année garde sa classe (`409 already_enrolled`).

## 4. Poste à pourvoir

Une matière a toujours un enseignant. Quand une classe n'en a pas, ses matières et ses cours **attendent** : ils sont recopiés dès qu'un enseignant de la section est affecté à la classe. Deux cours qui tomberaient à la même heure pour une personne ne sont pas repris : `skipped_lessons` en donne le nombre à la création.

## 5. Espace parent

- `results/` et `tuition/` acceptent `?academic_year=` et renvoient `years` : les années de l'enfant, avec leur classe et leur reste à payer.
- `results/` renvoie `annual` (`average`, `outcome`, `next_classroom_name`) quand les six séquences sont publiées. La décision n'apparaît qu'une fois la nouvelle année activée.
- Une année à venir est invisible (`404`) jusqu'à son activation.
- `is_waived: true` : l'école ne réclame plus les impayés de cette année. Ils ne sont pas effacés. Le choix ne prend effet qu'une fois l'année terminée.
- Une année à venir est aussi cachée au parent dans `/api/students/`, `/api/fees/` et `/api/payments/`.

## 6. Refus

`409` : `plan_already_started`, `next_year_exists`, `no_source_year`, `plan_not_ready` (avec `blockers`), `year_already_created`, `year_not_created`, `classroom_full`, `plan_quota_exceeded`, `already_enrolled`, `year_archived`, `year_active`.
