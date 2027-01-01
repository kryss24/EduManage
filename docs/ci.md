# Contrôles automatiques

Le dépôt est public et les contrôles tournent à chaque PR. Un contrôle rouge se corrige, ou s'explique dans son fichier d'exceptions, avec une raison.

| Contrôle | Ce qui le rend rouge | Exceptions | Quand |
|---|---|---|---|
| `secrets` | Clé secrète dans un fichier ou dans l'historique | `.gitleaks.toml` | Toute PR |
| `forbidden-files` | `.env`, clé privée, sauvegarde de base, fichier de plus de 2 Mo, même ajouté puis supprimé dans la PR | `ci/check_files.py` | Toute PR |
| `npm-audit` | Faille élevée ou critique dans une dépendance du frontend | `ci/npm_audit.py` | Toute PR |
| `workflows` | Erreur ou faiblesse dans les fichiers de CI | Commentaire `# zizmor: ignore[…]` | Toute PR |
| `backend-tests` | Migration dangereuse sans explication (`tests/core/test_migration_safety.py`), en plus des tests habituels | `ACCEPTED`, dans ce fichier | PR du backend |
| `backend-image` | L'image de production ne se construit pas, ne migre pas, ne répond pas, tourne en administrateur, ou contient une faille critique déjà corrigée en amont | `.trivyignore` | PR du backend |
| `backend-upgrade` | La mise à jour d'une base remplie échoue ou change le nombre de lignes ; l'ancienne ou la nouvelle version ne fonctionne plus dessus | — | PR du backend |
| `production-server` | L'installation complète d'un serveur échoue : HTTPS, isolation des écoles, retour arrière après une version cassée, sauvegarde et restauration ([`deploiement-vps.md`](deploiement-vps.md)) | — | PR qui touche `deploy/`, l'image ou les réglages ; étiquette `v…` |
| `backup-restore` | La base restaurée diffère de l'originale | — | Le lundi, à la main, et si `ci/` change |

## Publication sur Vercel

Deux projets Vercel, pour ne jamais mélanger de fausses et de vraies données.

| | Démo | Application |
|---|---|---|
| Projet Vercel | `edumanage` | `edumanage-app` |
| Données | Simulées | Vraies, par l'API |
| Publiée par | Une machine : `npm run deploy:demo`, dans `frontend/` | La CI, après une fusion |
| `develop` | — | Aperçu. L'API refuse son adresse : il ne touche pas aux données |
| `main` | — | Mise en ligne |

- **`deploy-vercel` est « skipped » sur une PR : c'est voulu.** Le code n'est publié qu'une fois fusionné.
- S'il manque un réglage, le contrôle reste vert, ne publie rien et affiche un avertissement qui le nomme.

Réglages à créer dans GitHub (*Settings → Secrets and variables → Actions*) :

| Nom | Type | Valeur |
|---|---|---|
| `VERCEL_APP_PROJECT_ID` | Secret | Identifiant du projet `edumanage-app` (*Settings → General* dans Vercel) |
| `API_ORIGIN` | Variable | `https://api.mondomaine.com`, sans `/` à la fin |
| `APP_ORIGIN` | Variable | `https://app.mondomaine.com`, sans `/` à la fin |

`VERCEL_TOKEN` et `VERCEL_ORG_ID` existent déjà. `VERCEL_PROJECT_ID` et `VERCEL_DEMO_MOCKS` ne servent plus.

**Même domaine racine pour les deux adresses** : sinon le navigateur bloque la connexion. L'adresse en `.vercel.app` ne permet donc pas de se connecter. L'API est appelée en direct, sans passer par Vercel : elle voit la vraie adresse IP de chacun, dont dépend la limite de tentatives de connexion.

## Une clé secrète a été trouvée

La supprimer du code **ne suffit pas** : elle reste lisible dans l'historique public.

1. La remplacer chez le service concerné et sur le serveur. L'ancienne ne doit plus fonctionner.
2. La retirer du code et la lire depuis l'environnement.
3. Si la PR n'est pas fusionnée, refaire la branche sans ce commit.

Pour une fausse clé de test, ajouter sa **valeur exacte** à `.gitleaks.toml`, jamais un dossier entier.

## Une migration est jugée dangereuse

Pendant un déploiement, l'ancienne version tourne encore sur la base déjà migrée.

- **Supprimer ou renommer une colonne** : une première livraison cesse de l'utiliser, la suivante la supprime. Expliquer alors la seconde dans `ACCEPTED`.
- **Index** : `AddIndexConcurrently`, dans une migration `atomic = False`.
- **Champ obligatoire, changement de type, contrainte** : sans danger sur une table de quelques lignes ; sinon, le faire en plusieurs étapes.

`backend-upgrade` refuse aussi une migration qui change le nombre de lignes. Si c'est voulu, le nom de la table s'affiche : l'ajouter à `GROWS` dans `ci/upgrade.sh`, avec la raison. Une ligne perdue reste refusée.

## Lancer un contrôle à la main

```sh
python3 ci/check_files.py origin/develop
python3 ci/npm_audit.py
docker build --build-arg REQUIREMENTS_FILE=requirements/base.txt -t edumanage-backend:ci backend
ci/boot_image.sh edumanage-backend:ci

# Bases provisoires, créées puis supprimées dans le conteneur indiqué. Jamais sur le serveur réel.
export DB_CONTAINER=… DATABASE_URL=postgres://…
git worktree add ../avant origin/develop
ci/upgrade.sh ../avant
ci/backup_restore.sh
```

## Mises à jour proposées par Dependabot

- Dependabot lit ses réglages sur `main`. **Tant que `develop` n'y est pas fusionné, ses PR visent `main` : ne pas les fusionner.** Les reprendre sur une branche de `develop`.
- `jsdom` reste en version 30 : avec la 31, `vitest` 5.1.2 ne sait pas lire un fichier envoyé, et un test échoue.

## Limites

- Les contrôles n'empêchent une fusion que s'ils sont déclarés **obligatoires** dans les réglages GitHub de `develop` et `main`.
- La sauvegarde du lundi est lancée par GitHub depuis `main` : elle ne démarre qu'une fois ce fichier arrivé dans `main`. Elle vérifie la méthode sur des données de démonstration, pas les sauvegardes du serveur.
- Une faille publiée aujourd'hui peut rendre rouge une PR sans rapport. Corriger la dépendance dans une PR à part.
- Dependabot met à jour les actions GitHub, mais ni Gitleaks, ni Trivy, ni actionlint, ni zizmor : changer leur version et leur empreinte à la main.
