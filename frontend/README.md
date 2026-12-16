# Frontend EduManage

Application web React + TypeScript + Vite + Tailwind CSS pour **EduManage**, consommant l'API Django REST Framework de [`../backend`](../backend).

## Scripts utiles

```bash
npm ci
npm run dev        # Serveur de développement (port 3000, proxy /api → localhost:8000)
npm run lint       # ESLint (interdit localStorage et sessionStorage)
npm run typecheck  # Vérification TypeScript stricte (tsc -b)
npm test           # Tests unitaires Vitest + Testing Library
npm run build      # Build de production
```

## Structure (`src/`)

- `api/` : client HTTP `apiFetch`
- `auth/` : contexte d'authentification et mode démo temporaire (`VITE_USE_MOCK_AUTH`)
- `components/ui/` : composants d'interface réutilisables
- `config/` : configuration de la navigation par rôle et niveau d'accès
- `layouts/` : `AppLayout` (administration / personnel) et `ParentLayout` (mobile-first parents)
- `pages/` : écrans de l'application (en français)
- `types/` : types TypeScript partagés
