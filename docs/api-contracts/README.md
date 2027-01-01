# Contrats d'API — Procédure « Contrat d'abord » (Frontend → Backend)

Ce dossier regroupe les spécifications d'API rédigées par le frontend pour les modules dont le backend n'est pas encore livré (sprints F2 à F7). Chaque document sert de **référence partagée** entre les développeurs frontend et backend.

## Procédure pour tout nouveau module

1. **Rédiger le contrat** dans `docs/api-contracts/<module>.md` (statut initial : `proposé`) :
   - Routes, méthodes HTTP et paramètres de requête (`page`, `page_size`, filtres et tris en liste blanche).
   - Schémas de requête et de réponse (pagination DRF `{ count, next, previous, results }`, types et formats exacts).
   - Règles métier et validations.
   - Matrice des droits par rôle (`SUPER_ADMIN`, `SCHOOL_ADMIN`, `TEACHER`, `PARENT`, `CASHIER`) et isolation multi-tenant (`404` pour une autre école, `X-School-Id` pour le `SUPER_ADMIN`).
   - Codes d'erreur (`400` par champ, `401`, `403`, `404`, `409` avec champ `code`).
   - Exemples JSON complets.
2. **Définir les types TypeScript** dans `frontend/src/api/types/` en attendant la génération OpenAPI depuis le backend (`npm run api:types` dans `frontend/src/api/generated/`).
3. **Implémenter les handlers MSW** dans `frontend/src/mocks/handlers/` en reproduisant strictement le contrat (validations, codes `409`, isolation par école, droits par rôle).
4. **Bascule vers l'API réelle** (prompt **T**) : lorsque le ticket backend est fusionné dans `develop`, régénérer les types, basculer sur `src/api/generated/`, aligner les handlers MSW et consigner les éventuels écarts dans `docs/api-contracts/<module>-ecarts.md`.

## Modules déjà livrés par le backend (source de vérité directe)

- Authentification (`SCRUM-8`) : [`docs/api-auth.md`](../api-auth.md)
- Calendrier scolaire et classes (`SCRUM-10`) : [`docs/api-academics.md`](../api-academics.md)
- Écoles, comptes et mot de passe oublié (`SCRUM-11`) : [`docs/api-tenants-users.md`](../api-tenants-users.md), écarts avec le contrat : [`schools-users-ecarts.md`](schools-users-ecarts.md)
- Modèles de l'école, bulletin et carte d'élève (`SCRUM-44`) : [`document-templates.md`](document-templates.md)
- Emploi du temps (`SCRUM-48`) : [`timetable.md`](timetable.md)
- Présences (`SCRUM-49`) : [`attendance.md`](attendance.md)
- Pointage des enseignants (`SCRUM-50`) : [`check-ins.md`](check-ins.md)
- Cartes à scanner et appel sans réseau (`SCRUM-51`) : [`badges.md`](badges.md)
- Contrôles automatiques et alertes aux parents (`SCRUM-52`) : [`checks.md`](checks.md), [`alerts.md`](alerts.md)
- Heures des vacataires et paie (`SCRUM-53`) : [`payroll.md`](payroll.md)
- Nouvelle année et passage des élèves (`SCRUM-54`) : [`year-plans.md`](year-plans.md)
- Tableaux d'honneur (`SCRUM-45`) : [`honor-rolls.md`](honor-rolls.md)
- Réglages de l'établissement (`SCRUM-33`) : [`docs/api-school-settings.md`](../api-school-settings.md), écarts avec le contrat : [`school-settings-ecarts.md`](school-settings-ecarts.md)
- Élèves, inscriptions, tuteurs et photos (`SCRUM-12`) : [`docs/api-students.md`](../api-students.md), écarts avec le contrat : [`students-ecarts.md`](students-ecarts.md)
- Enseignants, affectations et matières (`SCRUM-13`) : [`docs/api-teachers-subjects.md`](../api-teachers-subjects.md), écarts avec le contrat : [`teachers-subjects-ecarts.md`](teachers-subjects-ecarts.md)
- Un enseignant, plusieurs écoles (`SCRUM-39`) : [`docs/api-teachers-subjects.md`](../api-teachers-subjects.md#7-plusieurs-écoles), contrat : [`teacher-schools.md`](teacher-schools.md), précisions : [`teacher-schools-ecarts.md`](teacher-schools-ecarts.md)
- Pension et tranches (`SCRUM-14`) : [`docs/api-finance-fees.md`](../api-finance-fees.md), écarts avec le contrat : [`fees-ecarts.md`](fees-ecarts.md)
- Validation des notes et bulletins (`SCRUM-19`) : [`docs/api-grade-workflow.md`](../api-grade-workflow.md), écarts avec le contrat : [`grade-workflow-ecarts.md`](grade-workflow-ecarts.md)
- Paiements et reçus (`SCRUM-17`) : [`docs/api-finance-payments.md`](../api-finance-payments.md), écarts avec le contrat : [`payments-ecarts.md`](payments-ecarts.md)
- Reçus et bulletins PDF, exports, identité de l'école (`SCRUM-20`, `SCRUM-22`) : [`docs/api-documents.md`](../api-documents.md), écarts avec le contrat : [`documents-ecarts.md`](documents-ecarts.md)
- Salaires et rapports financiers (`SCRUM-20`) : [`docs/api-finance-salaries-reports.md`](../api-finance-salaries-reports.md), écarts avec les contrats : [`salaries-ecarts.md`](salaries-ecarts.md), [`reports-ecarts.md`](reports-ecarts.md)
- Espace parent, assistance et mots aux parents (`SCRUM-21`) : [`docs/api-parent.md`](../api-parent.md), demandes des parents : [`support-requests.md`](support-requests.md), écarts avec les contrats : [`parent-ecarts.md`](parent-ecarts.md), [`school-notices-ecarts.md`](school-notices-ecarts.md)
- Notes et moyennes (`SCRUM-16`) : [`docs/api-grades.md`](../api-grades.md), écarts avec le contrat : [`grades-ecarts.md`](grades-ecarts.md)

## Contrats proposés (en attente d'implémentation backend)

- Licences composées par le super administrateur (`SCRUM-43`) : [`licences.md`](licences.md)
- Informations légales et accords des parents (`SCRUM-42`) : [`legal.md`](legal.md)
- Un compte par personne, plusieurs rôles (`SCRUM-40`, `SCRUM-41`) : [`spaces.md`](spaces.md), état du backend : [`spaces-ecarts.md`](spaces-ecarts.md)
- Notes, grilles de saisie et évolution (`SCRUM-15`) : [`grades.md`](grades.md)
- Enregistrement idempotent des notes et conflits (`SCRUM-27`) : [`idempotence.md`](idempotence.md)
- Paiements de pension, reçus et annulations (`SCRUM-18`) : [`payments.md`](payments.md)
- Workflow de validation des notes et classements (`SCRUM-18`) : [`grade-workflow.md`](grade-workflow.md)
- Tableaux de bord administrateur et enseignant (`SCRUM-24`) : [`dashboards.md`](dashboards.md)
