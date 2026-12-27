# Contrats d'API — Tableaux de bord (`SCRUM-24`)

- **Statut** : `proposé` (à valider par l'équipe backend avant implémentation Django/DRF)
- **Sprint frontend** : F6 (`SCRUM-24`)
- **Types** : `frontend/src/api/types/dashboards.ts`

Deux synthèses en lecture seule, calculées à partir des autres modules : aucune table nouvelle.

## 1. Droits et isolation multi-tenant

| Endpoint | SUPER_ADMIN | SCHOOL_ADMIN | TEACHER | CASHIER | PARENT |
|---|---|---|---|---|---|
| `/api/dashboards/admin/` | oui (`X-School-Id` requis) | oui | `403` | `403` | `403` |
| `/api/dashboards/teacher/` | `403` | `403` | oui, ses classes et ses matières | `403` | `403` |

Tout est filtré sur l'école courante. Une année d'une autre école renvoie `404`.

## 2. `GET /api/dashboards/admin/`

**Paramètre** : `academic_year` (UUID, facultatif ; défaut : année active).

```json
{
  "academic_year": "22222222-0000-4000-8000-000000000001",
  "academic_year_label": "2025-2026",
  "available_years": [{ "id": "...", "label": "2025-2026", "is_active": true, "is_archived": false }],
  "students_count": 90,
  "girls_count": 42,
  "boys_count": 48,
  "teachers_count": 8,
  "classrooms_count": 7,
  "school_average": 13.42,
  "evolution": [
    { "sequence_id": "...", "sequence_number": 1, "label": "Séq. 1", "average": 12.9, "published_classrooms_count": 6 }
  ],
  "headcounts": [{ "classroom": "...", "classroom_name": "CP1", "students_count": 15, "girls_count": 7, "boys_count": 8, "average": 13.22 }],
  "tuition": {
    "total_expected": 2175000,
    "total_collected": 680000,
    "total_remaining": 1495000,
    "recovery_rate": 31.3,
    "overdue_students_count": 14,
    "statuses": [{ "status": "PAID", "students_count": 25 }, { "status": "OVERDUE", "students_count": 35 }]
  },
  "cash_flow": [{ "month": "2025-09", "tuition_collected": 1850000, "salaries_paid": 440000 }],
  "average_distribution": [{ "min": 0, "max": 10, "students_count": 11 }],
  "grade_progress": [
    { "classroom": "...", "classroom_name": "CP1", "sequences": [{ "sequence": "...", "sequence_number": 1, "status": "PUBLISHED" }] }
  ],
  "recent_activities": [
    { "id": "...", "label": "Notes de CP1 publiées, séquence 5", "actor_name": "Paul Mbarga", "created_at": "2026-05-11T08:30:00Z" }
  ]
}
```

**Règles**

- `evolution` : moyenne des moyennes pondérées des élèves, **classes publiées uniquement**. Une séquence sans classe publiée est absente. `published_classrooms_count` indique sur combien de classes porte la moyenne.
- `school_average` : même calcul sur toutes les séquences publiées de l'année, `null` si rien n'est publié.
- `headcounts` : classes dans l'ordre des niveaux, y compris les classes vides.
- `tuition` : mêmes règles que `GET /api/reports/recovery/` ; les deux écrans doivent afficher les mêmes montants. Entiers FCFA.
- `headcounts[].average` : même calcul que `school_average`, limité à la classe ; `null` si rien n'est publié.
- `tuition.statuses` : tous les élèves inscrits, un seul statut chacun (`PAID`, `PARTIAL`, `PENDING`, `OVERDUE`, `UNCONFIGURED`) ; un statut sans élève est absent. La somme égale `students_count`.
- `cash_flow` : une ligne par mois de l'année scolaire, même vide, selon la **date de paiement**. Paiements annulés exclus. Un paiement fait hors de l'année scolaire (rattrapage après juin) compte dans `tuition`, pas ici.
- `average_distribution` : moyenne annuelle de chaque élève sur les séquences publiées. Bornes 0, 10, 12, 14, 16, 20 (`min` incluse, `max` exclue, sauf 20). Tableau vide si rien n'est publié.
- `grade_progress` : classes ayant des élèves, toutes les séquences de l'année. `EMPTY` = séquence ouverte sans aucune note.
- La liste « À traiter » de l'écran est déduite de `grade_progress` (`SUBMITTED` à valider, `VALIDATED` à publier) et de `overdue_students_count` : aucun champ dédié.
- `recent_activities` : 8 entrées au plus, de la plus récente à la plus ancienne, tirées de `core.AuditLog`. **`label` est rédigé par le serveur et ne contient ni nom d'élève, ni montant, ni adresse IP, ni contenu de `metadata`.** Les événements de sécurité (connexions, mots de passe, verrouillages) sont exclus.

## 3. `GET /api/dashboards/teacher/`

Sans paramètre : année active et séquence en cours.

```json
{
  "academic_year": "...",
  "academic_year_label": "2025-2026",
  "sequence": { "id": "...", "number": 6, "start_date": "2026-05-11", "end_date": "2026-06-30" },
  "classrooms_count": 2,
  "students_count": 30,
  "entered_count": 8,
  "expected_count": 150,
  "classrooms": [
    {
      "classroom": "...",
      "classroom_name": "CP1",
      "students_count": 15,
      "workflow_status": "OPEN",
      "subjects": [
        {
          "subject": "...",
          "subject_name": "Mathématiques",
          "entered_count": 8,
          "expected_count": 15,
          "evolution": [{ "sequence_id": "...", "sequence_number": 1, "label": "Séq. 1", "average": 12.15 }]
        }
      ]
    }
  ]
}
```

**Règles**

- Seules les matières confiées à l'enseignant sont renvoyées, dans les classes auxquelles il est affecté.
- `expected_count` d'une matière : effectif de la classe. Les totaux additionnent les matières.
- `evolution` : moyenne simple de la matière, seulement pour les séquences dont **toutes** les notes sont saisies.
- `workflow_status` : statut de la classe pour la séquence en cours ; la saisie n'est proposée que si `OPEN`.

## 4. `GET /api/dashboards/platform/`

Vue globale du **super administrateur seulement** (`403` sinon), sans `X-School-Id`. Statut : backend prêt (SCRUM-47), écran sur données simulées.

```json
{
  "active_schools_count": 1,
  "inactive_schools_count": 0,
  "students_count": 182,
  "teachers_count": 9,
  "parents_count": 140,
  "schools": [
    {
      "id": "11111111-0000-4000-8000-000000000001",
      "name": "École Les Palmiers",
      "city": "Douala",
      "currency": "XAF",
      "timezone": "Africa/Douala",
      "plan": "STARTER",
      "is_active": true,
      "academic_year_label": "2026-2027",
      "classrooms_count": 6,
      "students_count": 182,
      "teachers_count": 9,
      "classrooms_limit": 6,
      "students_limit": 200,
      "created_at": "2026-08-15T09:00:00Z",
      "last_activity_at": "2026-12-26T16:40:00Z",
      "active_users_count": 41,
      "steps": {
        "classrooms": "2026-08-16T09:00:00Z",
        "students": "2026-08-17T09:00:00Z",
        "teachers": "2026-08-18T09:00:00Z",
        "grades": "2026-09-08T09:00:00Z",
        "payment": "2026-08-24T09:00:00Z",
        "results": null,
        "parent": null
      }
    }
  ],
  "weeks": ["2026-12-14", "2026-12-21"],
  "roles": [
    { "role": "TEACHER", "accounts_count": 12, "weekly_active": [10, 9] }
  ],
  "modules": [
    { "module": "grades", "schools_count": 2, "actions_count": 3862, "errors_count": 3, "response_ms": 420 }
  ],
  "busy_hours": [[0, 41, 262, 214, 158, 63]]
}
```

- **Aucun nom de personne, aucun montant** : seulement des effectifs et des noms d'écoles.
- Élèves et classes : année active de chaque école. Les totaux ne comptent que les écoles actives.
- `teachers_count` et `parents_count` du haut : des **personnes**. Un enseignant de deux écoles compte une fois.
- Limites : celles de [`plans.md`](../plans.md), `null` si illimité. L'écran signale une école à partir de 90 %.

### Usage
- `steps` : date de chaque première fois, `null` si elle n'est pas arrivée. L'écran en déduit le **déclic** : l'étape avec le plus grand écart entre la part d'écoles encore actives qui l'ont franchie et celle des autres. C'est un lien, pas une preuve ; une réserve s'affiche sous 20 écoles.
- `last_activity_at`, `active_users_count` : une école est « utilisée » si quelqu'un y a agi ces 7 derniers jours. Les actions du super administrateur ne comptent pas.
- `weeks` : 12 lundis, le plus récent à la fin ; `weekly_active` suit le même ordre et compte des personnes différentes.
- `roles` : une ligne par rôle (`SCHOOL_ADMIN`, `TEACHER`, `CASHIER`, `PARENT`). Une personne à plusieurs rôles compte dans le rôle utilisé.
- `modules` : 30 jours, clés de `frontend/src/config/modules.ts`. `errors_count` : réponses `5xx` et envois sans réseau refusés. `response_ms` : 95e centile, `null` sans mesure.
- `busy_hours` : 7 jours (lundi d'abord) × 6 tranches de 4 heures, sur 30 jours, à l'heure de chaque école.

### D'où viennent les chiffres
- Effectifs et étapes : tables existantes, sauf `parent` (journal d'audit).
- Usage : `UsageMiddleware` compte chaque demande **après** la réponse, par école, module et tranche de 4 heures. `platform_activeday` garde le compte et le jour, seulement pour compter des personnes différentes ; aucune route ne le montre.
- `USAGE_TRACKING=False` coupe la mesure.
