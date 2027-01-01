# Site public : référencement, en-têtes et vitesse

Ce que voient un visiteur, Google et les réseaux sociaux avant la connexion.

## Pages et titres

`frontend/src/config/pages.ts` contient toutes les adresses, leurs titres et les descriptions des pages publiques.

- **Ajouter une page** : une ligne dans ce fichier et, pour une page privée, son adresse dans `frontend/vercel-output.json` (deux règles : `x-robots-tag` et `dest`). Un test échoue en cas d'oubli.
- **Google** n'affiche que les pages marquées `indexed: true`. Les autres envoient `noindex`.
- **Changer de nom de domaine** : construire avec `VITE_SITE_URL=https://…`. Le plan du site, `robots.txt` et l'image de partage suivent.

## Accueil : démo ou vraie version

La démo propose « Tester la démo ». La vraie version propose « Se connecter » et ne parle pas de démo : `scripts/check-prod-bundle.mjs` le vérifie dans la page construite.

## Construction

`npm run build` lance ensuite `scripts/prerender.mjs`, qui crée :

| Fichier | Rôle |
|---|---|
| `accueil.html` | L'accueil déjà écrit dans le HTML : visible tout de suite, lisible sans JavaScript |
| `confidentialite.html`, `cookies.html`, `conditions-utilisation.html`, `mentions-legales.html` | Les documents légaux, lisibles sans JavaScript |
| `login.html`, `forgot-password.html`, `reset-password.html`, `404.html` | L'application, avec le bon titre |
| `sitemap.xml`, `robots.txt` | Pour les moteurs de recherche |

`index.html` reste la page de l'application connectée et du mode hors connexion. `partage.png` (1200 × 630) est l'image affichée quand on partage le lien ; les logos d'origine sont dans `docs/marque/`.

## Hébergeur : `frontend/vercel-output.json`

- **Sécurité** : seuls les fichiers du site s'exécutent, et aucun autre site ne peut l'afficher dans un cadre.
- **Adresse inconnue** : vrai code 404.
- **Adresse de l'API** : ajoutée à `connect-src` par `scripts/vercel-output.mjs`, depuis `API_ORIGIN` ([`ci.md`](ci.md#publication-sur-vercel)). Sans elle, le navigateur bloque toutes les requêtes.

## Mesures

Le 27/12/2026, version de démo servie en local, écran de 360 px, 3G simulée (1,6 Mbit/s, 150 ms) :

| | Avant | Après |
|---|---|---|
| Accueil, affichage du contenu principal | 5,6 s | 0,9 s |
| Connexion, décalage au chargement (limite conseillée : 0,1) | 0,15 | 0,002 |

La démo charge en plus environ 200 Ko de données simulées, absentes de la version de production.

## Documents légaux

| Adresse | Texte |
|---|---|
| `/confidentialite` | `frontend/src/features/legal/PrivacyPage.tsx` |
| `/cookies` | `CookiesPage.tsx` |
| `/conditions-utilisation` | `TermsPage.tsx` |
| `/mentions-legales` | `LegalNoticePage.tsx` |

- **À faire relire par un juriste avant d'enregistrer de vrais élèves.** Les textes décrivent ce que fait l'application ; ils n'ont pas été validés. Il doit aussi fournir la loi applicable et le tribunal, marqués `[À COMPLÉTER]` dans les conditions.
- **Éditeur** : le super administrateur le remplit dans Paramètres, « Éditeur du site ». Tant que l'API n'est pas branchée, la saisie est perdue au rechargement.
- **Changer un texte** : mettre à jour `LEGAL_VERSION` dans `pages.ts`. Si les conditions changent de façon importante, augmenter aussi la version du serveur : chaque parent devra accepter de nouveau ([`legal.md`](api-contracts/legal.md)).
- **À corriger dans les textes si l'un de ces réglages change** : durée de connexion (`JWT_REFRESH_HOURS`, 8 heures), notifications (180 jours), sauvegardes (30 jours), notes hors connexion (24 heures).

## Cookies

Aucun traceur ni mesure d'audience. L'application pose le cookie de connexion et, après « J'ai compris », `edumanage_cookies_lu` pendant 6 mois pour ne plus afficher le message. Elle garde aussi sur l'appareil les notes saisies hors connexion pendant 24 heures.

Le message **informe** sans proposer de refuser, car rien n'est facultatif. **Ajouter un outil de mesure ou de publicité impose de demander l'accord avant de le charger.**
