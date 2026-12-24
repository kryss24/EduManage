# Application installable et saisie hors connexion

## 1. Ce qui fonctionne sans réseau

| Fonction | Sans réseau |
|---|---|
| Ouvrir l'application déjà visitée | Oui |
| Saisir une grille préparée sur l'appareil | Oui, envoi au retour du réseau |
| Tout le reste (autres grilles, élèves, paiements, bulletins) | Non, message clair |

Un paiement n'est jamais mis en attente : un reçu exige la réponse du serveur.

## 2. Service worker

`src/sw.ts`, compilé en `/sw.js` par `vite-plugin-pwa` (`injectManifest`).

- **En cache** : HTML, JS, CSS, polices et images de l'application, avec empreinte.
- **Jamais en cache** : tout ce qui passe par `/api/` (données, authentification, téléchargements). Aucune règle de cache à l'exécution n'existe ; ne pas en ajouter. `e2e/hors-ligne.e2e.ts` le vérifie.
- **Mise à jour** : le message « Nouvelle version disponible » propose Recharger. Rien ne se recharge seul, une saisie est peut-être en cours.
- **Installation** : lien « Installer l'application » sur la page de connexion, dans le menu et dans le profil côté parent, tant que l'application n'est pas installée. Il lance l'installation si le navigateur le permet (Chrome, Edge) ; sinon il affiche les étapes pour l'appareil. Un navigateur ne signale pas toujours qu'elle est déjà installée.
- **Démo** : le même service worker charge aussi MSW. Ce code est absent du build de production (`npm run verify:prod`).
- **Développement** : pas de service worker d'application ; utiliser le build de démo.

## 3. Données gardées sur l'appareil

Base IndexedDB `edumanage-hors-ligne`, écrite seulement après « Préparer hors connexion ».

| Contenu | Détail |
|---|---|
| Grille | Matière, classe, séquence ; identifiant, nom, matricule et note de chaque élève |
| File d'attente | Notes modifiées, clé d'idempotence, nombre d'essais, conflits |
| Profil | Compte, école et droits, pour rouvrir l'application. **Aucun jeton ni mot de passe** |

**Effacement**

| Moment | Effet |
|---|---|
| Envoi réussi, conflits réglés | La grille disparaît |
| Déconnexion | Tout disparaît, après confirmation s'il reste des notes |
| 24 h après la préparation | Tout disparaît, **y compris les notes non envoyées** ; la date limite est affichée |
| « Retirer de l'appareil » | La grille disparaît |
| Changement de mot de passe, ou connexion d'un autre compte | Le profil disparaît ; les notes en attente restent, visibles de leur seul auteur, jusqu'à 24 h |

Une page web ne peut rien effacer quand elle est fermée : passé 24 h, l'effacement a lieu à l'ouverture suivante de l'application.

## 4. Synchronisation

1. Au retour du réseau, après une reconnexion, toutes les 15 s si un essai est dû, ou avec « Synchroniser maintenant ».
2. Un lot est figé avec sa clé d'idempotence et renvoyé à l'identique jusqu'à une réponse. Une correction faite entre-temps part dans le lot suivant.
3. Essais espacés : 5 s, 10 s, 20 s… jusqu'à 5 min, à ± 20 %.
4. Un seul onglet envoie à la fois (Web Locks).
5. Note modifiée à l'école ou séquence verrouillée : l'enseignant choisit dans « Mes grilles hors connexion ». Rien n'est écrasé sans choix.

**Pas de Background Sync** : le jeton d'accès n'existe qu'en mémoire de la page. Un envoi application fermée obligerait à le stocker. L'application doit donc être ouverte pour envoyer.

Contrat : [`docs/api-contracts/idempotence.md`](../../docs/api-contracts/idempotence.md).

## 5. Risques

| Risque | Réponse |
|---|---|
| **Données non chiffrées** : lisibles par qui a accès à l'appareil déverrouillé | Avertissement avant chaque préparation, données minimales, 24 h au plus |
| Appareil partagé | Grilles filtrées par compte ; se déconnecter après usage |
| Déconnexion sans réseau | Données locales effacées, mais le serveur ne peut pas révoquer la session : le cookie reste valable jusqu'à son expiration. Se déconnecter à nouveau avec du réseau |
| Données effacées par le navigateur (mémoire pleine, vidage) | Envoyer dès que possible |

**Effacer à la main** (appareil prêté ou perdu puis retrouvé) : se déconnecter, ou supprimer les données du site dans les réglages du navigateur.

## 6. À demander au responsable du déploiement

Aucune configuration web (`frontend/Caddyfile`, `deploy/`) n'est présente dans le dépôt.

- CSP des pages : `worker-src 'self'; manifest-src 'self'`.
- `Cache-Control: no-cache` sur `/sw.js`, `/index.html` et `/manifest.webmanifest`, sinon les mises à jour arrivent en retard.
- HTTPS obligatoire, sans quoi ni installation ni mode hors connexion.
- `/sw.js` servi à la racine, avec le type `text/javascript`, jamais remplacé par `index.html`.

## 7. Essayer en simulation

`npm run build:demo && npx vite preview`, puis « Panneau simulation » : « Couper le réseau » et « Créer un conflit à la prochaine synchronisation ». Le serveur simulé oublie tout au rechargement ; le mot de passe est alors redemandé.
