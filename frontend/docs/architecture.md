# Architecture Frontend — EduManage

Ce document décrit l'architecture de la couche de données, le fonctionnement des modes `mock` et `real`, les garde-fous de sécurité et la procédure pour ajouter un nouveau module métier (sprints F2 à F7).

---

## 1. Principes de la couche de données

- **Client HTTP unique** : les écrans et hooks appellent exclusivement `apiFetch` (`src/api/client.ts`) via les fonctions typées de `src/api/resources/`.
- **Aucune condition « si mock » dans les écrans** : en mode simulation, **MSW** (Mock Service Worker) intercepte les requêtes HTTP au niveau réseau (Service Worker dans le navigateur en dev, serveur Node dans Vitest avec **les mêmes handlers**).
- **Bascule par variable d'environnement** :
  - `VITE_API_MODE=mock` (défaut de `.env.example`) → active MSW en développement.
  - `VITE_API_MODE=real` → envoie les requêtes réelles vers `VITE_API_BASE_URL` (proxy Vite `/api` vers `http://localhost:8000` en développement).

---

## 2. Organisation des dossiers (`frontend/src/`)

```text
src/
  api/
    client.ts           # apiFetch, ApiError, single-flight refresh sur 401, X-School-Id
    errors.ts           # Extraction erreurs champs 400, codes 409, sequence_number
    pagination.ts       # Types DRF { count, next, previous, results } + query string
    queryKeys.ts        # Clés React Query scopées par école
    generated/          # Types générés depuis OpenAPI (npm run api:types)
    types/              # Types manuels pour les contrats non encore livrés côté backend
    resources/          # Une fonction typée par endpoint (auth.ts, academics.ts...)
  auth/
    AuthContext.tsx     # Contrat du contexte d'authentification
    AuthProvider.tsx    # Jeton d'accès en mémoire, refresh cookie HttpOnly, purge du cache
    ProtectedRoute.tsx  # Garde par authentification, rôle et fonctionnalité
    permissions.ts      # Helpers hasFeatureAccess et libellés des rôles
  config/
    env.ts              # Validation VITE_API_MODE (refus en production si mock)
    navigation.ts       # Menus filtrés par rôle et niveau d'accès
  features/<module>/
    hooks.ts            # Hooks React Query du module
    *Page.tsx           # Écrans du module
  features/offline/     # Grilles gardées sur l'appareil, file d'attente, conflits
  pwa/                  # Installation et mise à jour de l'application
  sw.ts                 # Service worker : fichiers de l'application seulement
  mocks/                # Jamais inclus dans le bundle de production
    seed.ts             # Jeu de données déterministe aligné sur seed_demo_data
    db.ts               # Base relationnelle en mémoire + config de simulation
    handlers/           # Handlers MSW par domaine
    browser.ts          # setupWorker (développement)
    node.ts             # setupServer (tests Vitest)
```

---

## 3. Garde-fous de sécurité et de build

1. **Refus au démarrage et au build en production** :
   - `resolveApiMode()` (`src/config/env.ts`) lève une erreur si `import.meta.env.PROD && VITE_API_MODE === 'mock'`.
   - Le plugin Vite `forbidMocksInProduction` (`vite.config.ts`) refuse le build si `VITE_API_MODE=mock`.
2. **Exclusion totale des mocks de `dist/`** :
   - Les imports vers `src/mocks/` et `src/components/dev/` sont dynamiques et gardés par `import.meta.env.DEV && resolveApiMode() === 'mock'`.
   - `vite.config.ts` supprime `dist/mockServiceWorker.js` en fin de build.
   - `npm run verify:prod` (`scripts/check-prod-bundle.mjs`), exécuté en CI, vérifie l'absence de `mockServiceWorker.js` et de toute chaîne caractéristique de mock dans `dist/`, ainsi que le respect des budgets JS (démarrage < 200 Ko gzip, chaque page < 120 Ko gzip ; voir [`qualite.md`](qualite.md)).
3. **Aucun secret ni jeton dans `localStorage` / `sessionStorage`** :
   - Règle ESLint `no-restricted-globals` + `no-restricted-syntax` active.
   - Le jeton `access` reste strictement en mémoire dans `AuthProvider` ; le `refresh` est porté par un cookie `HttpOnly` (ou un cookie de dev `edumanage_mock_refresh` en simulation).
4. **Isolation du cache React Query** :
   - Toutes les clés métier commencent par `['school', schoolId, ...]`.
   - `queryClient.clear()` est appelé à la déconnexion, à l'expiration de session et lors d'un changement d'école par le `SUPER_ADMIN` (`X-School-Id`).
5. **Données hors connexion** : seules les grilles préparées par l'enseignant sont gardées (IndexedDB, 24 h, effacées à la déconnexion) ; aucune réponse d'API n'entre dans les caches du navigateur. Voir [`hors-ligne.md`](hors-ligne.md).

---

## 4. Comment ajouter une ressource (procédure F2 → F7)

1. **Contrat d'abord** (si le backend n'existe pas encore) : rédiger `docs/api-contracts/<module>.md` (voir `docs/api-contracts/README.md`).
2. **Types** :
   - Si le backend existe : exécuter `npm run api:types` pour régénérer `src/api/generated/schema.ts`.
   - Sinon : ajouter les interfaces dans `src/api/types/<module>.ts`.
3. **Fonctions d'API** : créer `src/api/resources/<module>.ts` (une fonction typée par endpoint utilisant `apiFetch`).
4. **Clés de cache et hooks** : ajouter les clés dans `src/api/queryKeys.ts` (avec `schoolId`) puis les hooks `useQuery` / `useMutation` dans `src/features/<module>/hooks.ts`.
5. **Handlers MSW** : étendre `src/mocks/seed.ts` et ajouter `src/mocks/handlers/<module>.ts` (reproduire pagination DRF, listes blanches de tri/filtre, matrice de droits, isolation par école → 404, codes 409).
6. **Écrans & routes** : implémenter les pages dans `src/features/<module>/` et déclarer les routes + entrées dans `src/config/navigation.ts` et `src/App.tsx`. Si le module permet de créer des enregistrements, exposer un bouton d'import Excel réutilisant le composant partagé `ExcelImportModal` (`src/components/ui/ExcelImportModal.tsx`) avec un modèle `.xlsx` (`ExcelTemplateSpec`) propre à l'écran.
7. **Tests** : écrire les tests unitaires/intégration avec Vitest + Testing Library + MSW (`src/mocks/node.ts`) + `vitest-axe`.

---

## 5. Bascule vers le backend réel

- Copier `.env.example` en `.env.local` et définir `VITE_API_MODE=real`.
- Vérifier que le backend Django tourne (`docker compose up`) et que le proxy Vite (`/api` → `http://localhost:8000`) pointe dessus.
- Aucun écran ni hook métier n'a besoin d'être modifié.

---

## 6. Différences connues entre mocks et backend actuel

1. **Génération OpenAPI (`npm run api:types`)** : dans l'environnement sans daemon Docker ni Django installé sur l'hôte, `src/api/generated/schema.ts` a été rédigé manuellement à partir de `docs/api-auth.md`, `docs/api-academics.md` et des sérialiseurs backend. Dès que Docker tourne, `npm run api:types` régénère ce fichier depuis `drf-spectacular`.
2. **Codes `409` sur suppressions académiques** : dans `backend/apps/academics/api/services.py`, `delete_classroom` renvoie `code="classroom_has_dependencies"` et `YearArchivedError` renvoie `code="year_archived"`, mais `delete_academic_year`, `delete_sequence` et `delete_level` utilisent actuellement `AcademicConflictError` avec le code par défaut `"conflict"` (au lieu de `year_has_dependencies`, `sequence_has_grades`, `level_has_classrooms`). Le frontend gère **les deux** (codes explicites et repli sur `detail`), et les mocks renvoient les codes explicites attendus par le contrat.
3. **Sélecteur d'école du `SUPER_ADMIN` et endpoints F2 (`SCRUM-12`)** : les modules `/api/schools/`, `/api/users/`, `/api/auth/password-reset/*`, `/api/students/*`, `/api/guardians/`, `/api/teachers/*`, `/api/classrooms/{id}/teachers/` et `/api/subjects/*` reposent sur les contrats proposés dans `docs/api-contracts/` (`schools-users.md`, `students.md`, `teachers-subjects.md`) et sont simulés par MSW en attendant leur implémentation backend. `SuperAdminSchoolSelector` interroge `GET /api/schools/` (avec repli sur saisie manuelle d'UUID si indisponible).
4. **Champ `phone` dans Profil** : `UserSummarySerializer` (`backend/apps/accounts/serializers.py`) n'expose pas encore `phone` ; le type `AuthUser` le garde optionnel et l'écran affiche « Non renseigné » s'il est absent.
5. **Champ optionnel `Student.is_active` et `Teacher.email`** : le modèle Django `Student` ne définit pas encore `is_active`, et `Teacher.email` provient de `Teacher.user.email`. Le frontend garde `is_active` optionnel (affiché seulement s'il est renvoyé par l'API) et expose un champ `email` sur `Teacher` en attendant la validation backend.
6. **Bibliothèque de graphiques et contrat F3 (`SCRUM-15`)** :
   - Les graphiques (`StudentDetailPage`, `ClassroomDetailPage`) utilisent `ChartCard` (`src/components/ui/ChartCard.tsx`) avec **chargement différé** de `chart.js` (tree-shaké dans un chunk dédié `ChartJsCanvas`) et un bouton systématique **« Afficher en tableau »** garantissant l'accessibilité.
   - Les endpoints `/api/fees/*` et `/api/grades/*` (ainsi que `/api/students/{id}/grades/` et `/api/classrooms/{id}/grades-summary/`) suivent les contrats proposés `docs/api-contracts/fees.md` et `docs/api-contracts/grades.md` en attente d'implémentation backend.
   - Les formules de moyenne provisoire, de seuil de réussite (`PROVISIONAL_PASS_THRESHOLD = 10/20`) et la granularité mono-note isolée dans `GradeEntry` (`src/features/grades/entryAdapter.ts`) restent explicitement étiquetées **« à valider »** avec l'équipe pédagogique et backend.
7. **Paiements, reçus et validation des notes F4 (`SCRUM-18`)** :
   - Les endpoints `/api/payments/*` et `/api/grades/workflow/*` reposent sur les contrats proposés `docs/api-contracts/payments.md` et `docs/api-contracts/grade-workflow.md`.
   - Les statuts d'échéance (`PAID`, `PARTIAL`, `OVERDUE`, `PENDING`) sont calculés à partir de la date locale dans le fuseau horaire de l'école (`getLocalDateInTimezone`, ex. `Africa/Douala`) et les reçus provisoires utilisent la numérotation serveur `EDU-AAAA-XXXXXX` (l'export PDF officiel viendra en F5).
   - Le workflow d'annulation de paiement (réservé à `SCHOOL_ADMIN` / `SUPER_ADMIN`) et l'irréversibilité de la publication des notes restent à valider avec l'équipe backend.
8. **Téléchargements binaires, tâches asynchrones, salaires, rapports et espace parent F5 (`SCRUM-21`)** :
   - **Téléchargements Blob (`apiDownload` + `triggerBlobDownload`)** : `src/api/client.ts` expose `apiDownload()` (avec authentification JWT, en-tête `X-School-Id`, rafraîchissement 401 partagé et lecture du nom de fichier dans `Content-Disposition`) ; `src/utils/download.ts` crée une URL objet temporaire puis exécute systématiquement `URL.revokeObjectURL()` dans un bloc `finally`.
   - **Exports asynchrones (`useBatchReportCardsExport`)** : `POST /api/classrooms/{id}/report-cards/export/` retourne `202 Accepted` puis interroge `GET /api/documents/exports/{job_id}/` jusqu'à `COMPLETED`/`FAILED` avec barre de progression, reprise sur erreur (`Reprendre`) et nettoyage du timer au démontage.
   - **Contrats proposés F5** : `documents.md`, `salaries.md`, `reports.md` et `parent.md` simulent les reçus/bulletins PDF, paiements de salaire (intégrés en sorties dans le Centre financier), taux de recouvrement, export CSV des impayés et l'espace parent mobile cloisonné (`PARENT` limité à ses enfants et aux séquences `PUBLISHED`).
7. **Environnement local `real`** : non testé en direct dans cette session car le daemon Docker n'est pas disponible sur la machine d'exécution.
