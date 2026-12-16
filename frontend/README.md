# Frontend EduManage

Application web React + TypeScript + Vite + Tailwind CSS pour **EduManage**, consommant l'API Django REST Framework de [`../backend`](../backend).

## Configuration

Copier `.env.example` en `.env.local` si besoin :

- `VITE_API_MODE=mock|real` (`mock` par défaut en développement via MSW ; interdit en production)
- `VITE_API_BASE_URL=/api` (proxy Vite vers `http://localhost:8000` en développement)

## Scripts utiles

```bash
npm ci
npm run dev            # Serveur de développement (port 3000)
npm run lint           # ESLint (interdit localStorage et sessionStorage)
npm run typecheck      # Vérification TypeScript stricte (tsc -b)
npm test               # Tests unitaires Vitest + Testing Library + MSW (Node)
npm run test:coverage  # Tests avec rapport de couverture
npm run build          # Build de production (échoue si VITE_API_MODE=mock)
npm run verify:prod    # Vérifie l'absence de mocks dans dist/ et le budget JS < 200 Ko gzip
npm run api:types      # Génère src/api/generated/schema.ts depuis OpenAPI (Docker backend requis)
```

## Documentation technique

Voir [`docs/architecture.md`](docs/architecture.md) pour la couche de données, le mode simulation MSW et la procédure d'ajout d'une ressource.
