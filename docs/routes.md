# Inventaire des routes de l'API

> Fichier généré : ne pas le modifier. Le recréer avec `python manage.py export_routes` ; un test échoue s'il n'est plus à jour.

- **Niveau** : `L` lecture, `E` écriture, `A` administration (matrice de [`securite.md`](securite.md#2-matrice-de-permissions)).
- **Rôles** : obtenus en interrogeant les permissions de chaque vue. Un service peut refuser davantage : matière d'un collègue, enfant d'un autre parent, autre école.
- Le logo (`/api/school-settings/images/logo/`) est lisible par tous les comptes de l'école ; le cachet et la signature, par la direction seulement.
- `SUPER_ADMIN` doit désigner l'école par l'en-tête `X-School-Id`.
- `/api/schema/` n'existe qu'en développement (`DEBUG=True`).

| Route | Méthode | Fonctionnalité | Niveau | Rôles autorisés |
|---|---|---|---|---|
| `/api/academics/classrooms/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/classrooms/` | POST | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/classrooms/{pk}/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/classrooms/{pk}/` | PUT | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/classrooms/{pk}/` | PATCH | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/classrooms/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/context/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/levels/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/levels/` | POST | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/levels/{pk}/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/levels/{pk}/` | PUT | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/levels/{pk}/` | PATCH | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/levels/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/sequences/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/sequences/` | POST | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/sequences/{pk}/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/sequences/{pk}/` | PUT | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/sequences/{pk}/` | PATCH | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/sequences/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/years/` | POST | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/{pk}/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/academics/years/{pk}/` | PUT | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/{pk}/` | PATCH | `classrooms` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/{pk}/activate/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/{pk}/archive/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/{pk}/debts/` | PUT | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/academics/years/{pk}/generate-sequences/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/attendance/absences/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/attendance/justifications/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/attendance/justifications/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/attendance/justifications/{pk}/decide/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/attendance/justifications/{pk}/proof/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/attendance/roll-calls/` | GET | `attendance` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/attendance/roll-calls/` | POST | `attendance` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/attendance/roll-calls/sheet/` | GET | `attendance` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/attendance/roll-calls/{pk}/correct/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/auth/change-password/` | POST | — (Son propre compte) | — | Tous les comptes |
| `/api/auth/invitation/accept/` | POST | — (Lien à usage unique) | — | **Public** |
| `/api/auth/login/` | POST | — (Connexion) | — | **Public** |
| `/api/auth/logout/` | POST | — (Son propre compte) | — | Tous les comptes |
| `/api/auth/me/` | GET | — (Son propre compte) | — | Tous les comptes |
| `/api/auth/password-reset/` | POST | — (Demande de lien, réponse toujours identique) | — | **Public** |
| `/api/auth/password-reset/confirm/` | POST | — (Lien à usage unique) | — | **Public** |
| `/api/auth/refresh/` | POST | — (Renouvellement par le cookie, origine vérifiée) | — | **Public** |
| `/api/badges/offline/` | GET | `attendance` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/badges/students/{pk}/` | GET | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/badges/students/{pk}/replace/` | POST | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/check-ins/` | POST | `attendance` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/check-ins/arrivals/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/check-ins/arrivals/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/check-ins/mine/` | GET | `attendance` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/check-ins/room-codes/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/check-ins/room-codes/{pk}/renew/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/check-ins/teachers/{pk}/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/check-ins/teachers/{pk}/unlink-phone/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/checks/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/checks/{pk}/` | GET | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/checks/{pk}/close/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/checks/{pk}/reopen/` | POST | `attendance` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/classrooms/{classroom_id}/grades-summary/` | GET | `grades` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/classrooms/{classroom_id}/report-cards/export/` | POST | `report_cards` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/classrooms/{classroom_id}/teachers/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/classrooms/{classroom_id}/teachers/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/classrooms/{classroom_id}/teachers/{assignment_id}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/classrooms/{classroom_id}/teachers/{assignment_id}/replace/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/dashboards/activities/` | GET | — (Réservée à la direction) | — | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/dashboards/admin/` | GET | — (Réservée à la direction) | — | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/dashboards/platform/` | GET | `tenants` | L | SUPER_ADMIN |
| `/api/dashboards/teacher/` | GET | — (Réservée aux enseignants) | — | TEACHER |
| `/api/document-templates/` | GET | `school_settings` | L | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/` | POST | `school_settings` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/use-standard/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/{pk}/` | GET | `school_settings` | L | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/{pk}/` | PATCH | `school_settings` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/{pk}/` | DELETE | `school_settings` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/{pk}/example/` | GET | `school_settings` | L | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/{pk}/pages/{side}/` | GET | `school_settings` | L | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/document-templates/{pk}/use/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/documents/exports/{pk}/` | GET | `report_cards` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/documents/exports/{pk}/download/` | GET | `report_cards` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/fees/classrooms/{classroom_id}/config/` | PUT | `tuition_payments` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/fees/configs/` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/fees/configs/` | POST | `tuition_payments` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/fees/configs/{pk}/` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/fees/configs/{pk}/` | DELETE | `tuition_payments` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/fees/copy/` | POST | `tuition_payments` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/fees/overview/` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/grades/grid/` | GET | `grades` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/grades/grid/` | PUT | `grades` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/grades/records/` | GET | `grades` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/grades/subject-statuses/` | GET | `grades` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/grades/workflow/` | GET | `grades` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/grades/workflow/detail/` | GET | `grades` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/grades/workflow/publish/` | POST | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/grades/workflow/return/` | POST | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/grades/workflow/submit/` | POST | `grades` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/grades/workflow/validate/` | POST | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/guardians/` | GET | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/guardians/{pk}/` | GET | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/guardians/{pk}/` | PATCH | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/health/` | GET | — (Sonde de vie) | — | **Public** |
| `/api/honor-rolls/` | GET | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/honor-rolls/apply/` | POST | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/honor-rolls/print/` | POST | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/honor-rolls/remove/` | POST | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/honor-rolls/restore/` | POST | `grades` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/honor-rolls/settings/` | GET | `school_settings` | L | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/honor-rolls/settings/` | PATCH | `school_settings` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/licences/` | GET | `tenants` | A | SUPER_ADMIN |
| `/api/licences/` | POST | `tenants` | A | SUPER_ADMIN |
| `/api/licences/{pk}/` | PATCH | `tenants` | A | SUPER_ADMIN |
| `/api/licences/{pk}/` | DELETE | `tenants` | A | SUPER_ADMIN |
| `/api/parent/alerts/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/alerts/devices/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/alerts/devices/{pk}/` | PATCH | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/alerts/devices/{pk}/` | DELETE | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/alerts/devices/{pk}/test/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/children/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/children/{student_id}/absence-reasons/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/children/{student_id}/attendance/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/children/{student_id}/overview/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/children/{student_id}/results/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/children/{student_id}/timetable/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/children/{student_id}/tuition/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/consents/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/consents/` | PATCH | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/notifications/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/notifications/read-all/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/notifications/unread-count/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/notifications/{pk}/read/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/profile/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/profile/` | PATCH | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/school-requests/{pk}/accept/` | POST | — (Demandes adressées à ce compte) | — | SCHOOL_ADMIN, TEACHER, PARENT, CASHIER |
| `/api/parent/school-requests/{pk}/refuse/` | POST | — (Demandes adressées à ce compte) | — | SCHOOL_ADMIN, TEACHER, PARENT, CASHIER |
| `/api/parent/schools/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/support-requests/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/support-requests/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/support-requests/{pk}/` | GET | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/support-requests/{pk}/messages/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/parent/support-requests/{pk}/resolve/` | POST | — (Réservées aux parents, pour leurs enfants) | — | PARENT |
| `/api/payments/` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/payments/` | POST | `tuition_payments` | E | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/payments/receipts/verify/` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/payments/students/` | GET | `tuition_payments` | E | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/payments/students/{student_id}/status/` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/payments/summary/` | GET | `tuition_payments` | E | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/payments/{pk}/` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/payments/{pk}/cancel/` | POST | `tuition_payments` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/payments/{pk}/receipt.pdf` | GET | `tuition_payments` | L | SUPER_ADMIN, SCHOOL_ADMIN, PARENT, CASHIER |
| `/api/payroll/corrections/{pk}/` | POST | `teacher_salaries` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/payroll/corrections/{pk}/` | DELETE | `teacher_salaries` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/payroll/hours/` | GET | `teacher_salaries` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/payroll/hours/decide/` | POST | `teacher_salaries` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/payroll/payslip/` | GET | `teacher_salaries` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/payroll/permanents/` | GET | `teacher_salaries` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/payroll/teachers/{pk}/deduction/` | PUT | `teacher_salaries` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/payroll/teachers/{pk}/hours/` | GET | `teacher_salaries` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/post-requests/{pk}/accept/` | POST | — (Demandes adressées à ce compte) | — | SCHOOL_ADMIN, TEACHER, PARENT, CASHIER |
| `/api/post-requests/{pk}/refuse/` | POST | — (Demandes adressées à ce compte) | — | SCHOOL_ADMIN, TEACHER, PARENT, CASHIER |
| `/api/publisher/` | GET | — (Éditeur du site : mention légale publique) | — | **Public** |
| `/api/publisher/` | PATCH | `tenants` | A | SUPER_ADMIN |
| `/api/ready/` | GET | — (Sonde d'exploitation, sans détail interne) | — | **Public** |
| `/api/report-cards/` | GET | `report_cards` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/report-cards/{pk}/` | GET | `report_cards` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/reports/balance/` | GET | `financial_reports` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/reports/recovery/` | GET | `financial_reports` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/reports/transactions/export.csv` | GET | `financial_reports` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/reports/unpaid/` | GET | `financial_reports` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/reports/unpaid/export.csv` | GET | `financial_reports` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/salaries/payments/` | GET | `teacher_salaries` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/salaries/payments/` | POST | `teacher_salaries` | E | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/salaries/payments/{pk}/cancel/` | POST | `teacher_salaries` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/salaries/teachers/` | GET | `teacher_salaries` | L | SUPER_ADMIN, SCHOOL_ADMIN, CASHIER |
| `/api/school-notices/` | GET | `communications` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER, PARENT |
| `/api/school-notices/` | POST | `communications` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/school-notices/{pk}/` | PATCH | `communications` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/school-notices/{pk}/` | DELETE | `communications` | E | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/school-notices/{pk}/publish/` | POST | `communications` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school-notices/{pk}/reject/` | POST | `communications` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school-settings/` | GET | — (Lecture ouverte à tous les comptes de l'école) | — | Tous les comptes |
| `/api/school-settings/` | PATCH | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school-settings/images/` | GET | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school-settings/images/{kind}/` | GET | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school-settings/images/{kind}/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school-settings/images/{kind}/` | DELETE | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school/` | GET | `school_settings` | L | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/school/` | PATCH | `school_settings` | E | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/schools/` | GET | `tenants` | A | SUPER_ADMIN |
| `/api/schools/` | POST | `tenants` | A | SUPER_ADMIN |
| `/api/schools/{pk}/` | GET | `tenants` | A | SUPER_ADMIN |
| `/api/schools/{pk}/` | PATCH | `tenants` | A | SUPER_ADMIN |
| `/api/schools/{pk}/activate/` | POST | `tenants` | A | SUPER_ADMIN |
| `/api/schools/{pk}/deactivate/` | POST | `tenants` | A | SUPER_ADMIN |
| `/api/spaces/` | GET | — (Ses propres rôles et postes) | — | SCHOOL_ADMIN, TEACHER, PARENT, CASHIER |
| `/api/student-cards/print/` | POST | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/` | GET | `students` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER, PARENT |
| `/api/students/` | POST | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/{pk}/` | GET | `students` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER, PARENT |
| `/api/students/{pk}/` | PATCH | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/{pk}/` | DELETE | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/{pk}/guardians/` | POST | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/{pk}/guardians/{guardian_id}/` | DELETE | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/{pk}/photo/` | GET | `students` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER, PARENT |
| `/api/students/{pk}/photo/` | POST | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/{pk}/photo/` | DELETE | `students` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/students/{student_id}/grades/` | GET | `grades` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/students/{student_id}/report-card.pdf` | GET | `report_cards` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/subjects/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/subjects/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/subjects/bulk/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/subjects/{pk}/` | GET | `classrooms` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/subjects/{pk}/` | PATCH | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/subjects/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/support-requests/` | GET | `communications` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/support-requests/{pk}/` | GET | `communications` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/support-requests/{pk}/messages/` | POST | `communications` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/support-requests/{pk}/resolve/` | POST | `communications` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/teacher/school-requests/{pk}/accept/` | POST | — (Demandes adressées à ce compte) | — | SCHOOL_ADMIN, TEACHER, PARENT, CASHIER |
| `/api/teacher/school-requests/{pk}/refuse/` | POST | — (Demandes adressées à ce compte) | — | SCHOOL_ADMIN, TEACHER, PARENT, CASHIER |
| `/api/teacher/schools/` | GET | — (Ses propres écoles) | — | TEACHER |
| `/api/teachers/` | GET | `teachers` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/teachers/` | POST | `teachers` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/teachers/me/hours/` | GET | — (Ses propres heures) | — | TEACHER |
| `/api/teachers/me/salaries/` | GET | — (Ses propres versements) | — | TEACHER |
| `/api/teachers/me/salaries/{pk}/receipt.pdf` | GET | — (Ses propres versements) | — | TEACHER |
| `/api/teachers/{pk}/` | GET | `teachers` | L | SUPER_ADMIN, SCHOOL_ADMIN, TEACHER |
| `/api/teachers/{pk}/` | PATCH | `teachers` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/teachers/{pk}/` | DELETE | `teachers` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/changes/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/changes/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/entries/` | GET | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/entries/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/entries/{pk}/` | PATCH | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/entries/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/mine/` | GET | — (Ses propres cours) | — | TEACHER |
| `/api/timetable/settings/` | GET | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/settings/` | PATCH | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/timetable/week/` | GET | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/` | GET | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/{pk}/` | GET | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/{pk}/` | PATCH | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/{pk}/activate/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/{pk}/deactivate/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/{pk}/reset-password/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/{pk}/roles/{role}/activate/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/users/{pk}/roles/{role}/deactivate/` | POST | `school_settings` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/vacant-posts/` | GET | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/` | GET | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/` | GET | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/` | PATCH | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/create/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/enroll/` | POST | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/pupils/` | GET | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/pupils/{student_id}/` | PUT | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
| `/api/year-plans/{pk}/pupils/{student_id}/` | DELETE | `classrooms` | A | SUPER_ADMIN, SCHOOL_ADMIN |
