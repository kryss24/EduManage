# Alignement des contrats et de l'API

> Fichier généré : ne pas le modifier. Le recréer avec `python manage.py compare_contracts`. Les écarts voulus sont expliqués dans `<module>-ecarts.md`.

- Compare chaque contrat à [`openapi.yaml`](../openapi.yaml) : routes citées, et champs des exemples JSON, objets imbriqués compris.
- **Absent de l'API** est un écart. **En plus** ne casse rien : le frontend ignore le champ tant qu'il n'en a pas besoin.
- Ne compare ni les règles métier, ni les types, ni les textes sans exemple JSON.

| Contrat | Routes | Exemples | Résultat |
|---|---|---|---|
| [`dashboards`](dashboards.md) | 4 | 3 | **1 écart(s)** |
| [`documents`](documents.md) | 6 | 1 | Conforme |
| [`fees`](fees.md) | 7 | 6 | Conforme |
| [`grade-workflow`](grade-workflow.md) | 7 | 1 | Conforme |
| [`grades`](grades.md) | 6 | 6 | Conforme |
| [`idempotence`](idempotence.md) | 1 | 2 | Conforme |
| [`legal`](legal.md) | 5 | 2 | **4 écart(s)** |
| [`licences`](licences.md) | 4 | 1 | **5 écart(s)** |
| [`parent`](parent.md) | 9 | 1 | Conforme |
| [`payments`](payments.md) | 8 | 3 | Conforme |
| [`reports`](reports.md) | 3 | 1 | Conforme |
| [`salaries`](salaries.md) | 3 | 2 | Conforme |
| [`school-notices`](school-notices.md) | 6 | 1 | Conforme |
| [`school-settings`](school-settings.md) | 6 | 0 | **1 écart(s)** |
| [`schools-users`](schools-users.md) | 14 | 6 | Conforme |
| [`spaces`](spaces.md) | 13 | 1 | Conforme |
| [`students`](students.md) | 10 | 4 | Conforme |
| [`support-requests`](support-requests.md) | 9 | 0 | Conforme |
| [`teacher-schools`](teacher-schools.md) | 4 | 1 | Conforme |
| [`teachers-subjects`](teachers-subjects.md) | 13 | 6 | Conforme |

## dashboards

- **Route absente de l'API** : `GET /api/dashboards/platform/`

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 2. GET /api/dashboards/admin/ | `AdminDashboard` | — | `level_averages`, `tuition.today_collected` |
| 3. GET /api/dashboards/teacher/ | `TeacherDashboard` | — | `classrooms[].subjects[].entry_status` |
| 4. GET /api/dashboards/platform/ | aucun ne ressemble | — | — |

## documents

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 3.3 POST /api/classrooms/{classroom_id}/report-cards/export/ | `ExportJob` | — | `expires_at` |

## fees

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 2.2 FeeConfigDTO | `StaffFeeConfig` | — | `expected_total`, `students_count` |
| 3.3 PUT /api/fees/classrooms/{classroom_id}/config/ | `FeeConfigWrite` | — | `installments[].id`, `installments[].order` |

## grade-workflow

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 4.1 GET /api/grades/workflow/ | `WorkflowList` | — | `results[].own_grades` |

## grades

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 4.2 GET /api/grades/grid/ | `Grid` | — | `grade_step`, `lock_reason`, `rows[].average` |
| 4.3 PUT /api/grades/grid/ | `GridSave` | — | `detect_conflicts`, `grades[].base_updated_at` |
| 4.3 PUT /api/grades/grid/ | `GridSaved` | — | `results[].average`, `results[].code`, `results[].error`, `results[].server_updated_at`, `results[].server_value`, `results[].updated_at` |
| 4.6 GET /api/classrooms/{id}/grades-summary/ | `ClassroomSummary` | — | `students[].appreciation`, `workflow_status` |

## idempotence

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 3. Réponse 200 OK | `GridSaved` | — | `average_is_provisional`, `class_average`, `entry_status`, `graded_count`, `results[].average`, `results[].code`, `results[].error`, `results[].server_updated_at`, `results[].server_value`, `total_students` |

## legal

- **Route absente de l'API** : `GET /api/parent/consents/`
- **Route absente de l'API** : `PATCH /api/parent/consents/`
- **Route absente de l'API** : `GET /api/publisher/`
- **Route absente de l'API** : `PATCH /api/publisher/`

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 1. Éditeur du site | aucun ne ressemble | — | — |
| 2. Accords du parent | aucun ne ressemble | — | — |

## licences

- **Route absente de l'API** : `GET /api/licences/`
- **Route absente de l'API** : `POST /api/licences/`
- **Route absente de l'API** : `DELETE /api/licences/{id}/`
- **Route absente de l'API** : `PATCH /api/licences/{id}/`

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| Routes | `LinkedSchool` | `includes`, `modules`, `updated_at` | — |

## parent

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 2.2 GET /api/parent/children/{student_id}/overview/ | `ChildOverview` | — | `class_average`, `is_published` |

## payments

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 4.1 PaymentTransactionDTO | `Payment` | — | `entry_type` |
| 4.2 StudentTuitionDetailDTO | `AccountDetail` | — | `reserved_to_direction` |

## reports

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 2.1 GET /api/reports/recovery/ | `Recovery` | — | `classrooms[].overdue_amount` |

## school-settings

- **Route absente de l'API** : `POST /api/parent/support-messages/`

## schools-users

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| POST /api/schools/ | `SchoolCreate` | — | `admin`, `created_at`, `id`, `updated_at` |
| 3.3 Modèle SchoolUserDTO | `SchoolUser` | — | `closed_roles`, `roles` |
| POST /api/users/ | `SchoolUserCreate` | — | `closed_roles`, `date_joined`, `id`, `is_active`, `roles`, `school` |

## students

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 2.4 StudentListItemDTO et StudentDetailDTO | `StudentDetail` | — | `is_active` |
| 3.2 POST /api/students/ (création atomique) | `StudentWrite` | — | `guardians[].create_account`, `is_active` |

## teachers-subjects

| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |
|---|---|---|---|
| 2.1 Schéma TeacherDTO | `TeacherWithSalary` | — | `account_is_active` |
| POST /api/teachers/ | `TeacherWrite` | — | `create_account`, `deactivate_account` |
| 3.1 GET /api/classrooms/{classroom_id}/teachers/ | `ClassroomTeachersResponse` | — | `en_teacher.is_active`, `fr_teacher.is_active` |
| 4.1 Schéma SubjectDTO | `Subject` | — | `is_mine` |
