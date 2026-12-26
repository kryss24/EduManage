# Déploiement : serveur d'application, sauvegardes et restauration

Installation pas à pas sur un serveur : [`deploiement-vps.md`](deploiement-vps.md). Ce document explique les réglages et complète [`deploiement-cron.md`](deploiement-cron.md), [`deploiement-worker.md`](deploiement-worker.md), [`rls.md`](rls.md) et [`observabilite.md`](observabilite.md).

## 1. Ordre d'un déploiement

1. Sauvegarder la base (§ 3).
2. Mettre à jour l'image, avec `RELEASE=<étiquette ou SHA>`.
3. `python manage.py migrate`, puis `python manage.py createcachetable`.
4. Démarrer l'API et le worker, attendre que `GET /api/ready/` réponde `200`, puis envoyer le trafic.

Les index volumineux doivent être créés par `AddIndexConcurrently` dans une migration `atomic = False` : un index ordinaire bloque les écritures de toutes les écoles pendant sa création.

## 2. Réglages de gunicorn et de PostgreSQL

`backend/gunicorn.conf.py` est lu automatiquement. **Avant lui, l'image ne traitait qu'une requête à la fois pour toutes les écoles.**

| Variable | Défaut | Conseil |
|---|---|---|
| `WEB_CONCURRENCY` | 3 processus | Un par cœur, plus un. Compter 100 Mo chacun, et 100 Mo de plus par connexion en cours de vérification |
| `WEB_THREADS` | 4 fils par processus | Suffisant : les fils n'aident que pendant l'attente de la base |
| `WEB_TIMEOUT` | 60 s | Supérieur au plus long export CSV |
| `DB_CONN_MAX_AGE` | 60 s | Connexion gardée entre deux requêtes ; `0` pour l'ancien comportement |

- **Connexions PostgreSQL** : processus × fils, soit 12 par défaut, **24 avec la Row-Level Security** (le cache a la sienne), plus le worker, le cron et les sauvegardes. `max_connections = 100` (valeur d'origine) suffit pour un serveur ; vérifier la limite de l'offre chez un hébergeur.
- **Serveur placé devant** (nginx, hébergeur) : garder ses connexions inactives moins de 75 s, valeur de `keepalive` ; transmettre `X-Forwarded-Proto` et `X-Request-ID` ; régler `NUM_PROXIES`, sans quoi les limites de débit viseraient l'adresse du proxy.
- **Délais** : connexion à la base 5 s et lecture 60 s côté proxy conviennent.

## 3. Sauvegardes

Règle du cahier des charges : **une sauvegarde par jour, gardée 30 jours**. Sur le serveur, `deploy/production/backup.sh` le fait chaque nuit, avec chiffrement et copie ailleurs. À la main, sans ce script :

```sh
umask 077
docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > edumanage-$(date +%F).dump
test -s edumanage-$(date +%F).dump && find . -name 'edumanage-*.dump' -mtime +30 -delete
```

- La suppression des anciennes ne se fait que si la nouvelle existe.
- Le fichier contient toutes les données des élèves : le chiffrer, et en garder une copie **hors du serveur**.
- `pg_dump` doit utiliser le propriétaire super-utilisateur (`POSTGRES_USER`), jamais `edumanage_app` : la Row-Level Security lui cacherait des lignes.
- Garder à part `RECEIPT_SIGNING_KEY` et les autres secrets : ils ne sont pas dans la base, et sans cette clé les reçus déjà remis ne sont plus vérifiables.
- Photos, logos et signatures sont dans PostgreSQL : la sauvegarde les contient.

## 4. Restaurer

Toujours dans une base **neuve**, puis basculer : la base d'origine reste intacte si la restauration échoue.

```sh
docker compose exec -T db sh -c 'createdb -U "$POSTGRES_USER" edumanage_restauree'
docker compose exec -T db sh -c 'pg_restore --exit-on-error --no-owner -U "$POSTGRES_USER" -d edumanage_restauree' < edumanage-AAAA-MM-JJ.dump
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d edumanage_restauree -c ANALYZE'
```

**Ne pas oublier `ANALYZE`** : une base restaurée n'a pas de statistiques, et PostgreSQL choisit alors de très mauvais plans. Une requête mesurée à 16 ms en prenait 16 000.

Ces commandes sont rejouées chaque semaine sur des données de démonstration : voir [`ci.md`](ci.md).

1. Vérifier : `DATABASE_URL=…/edumanage_restauree python manage.py migrate --check`, puis comparer le nombre d'écoles, d'élèves, de notes et de paiements.
2. Avec la Row-Level Security : si le serveur est neuf, créer le rôle `edumanage_app` **avant** de restaurer, puis relancer `docs/rls/roles.sql` et `check_rls`.
3. Arrêter l'API et le worker, faire pointer `DATABASE_URL` et `DATABASE_MIGRATE_URL` vers la base restaurée, redémarrer, vérifier `/api/ready/`.

### Vérification effectuée

Le 26/12/2026, avec PostgreSQL 16 dans Docker, sur une base créée par `seed_demo_data` (2 écoles, 195 élèves, 2 730 notes, 93 paiements) :

- sauvegarde en 0,4 s (460 Ko), restauration en 5 s dans une base neuve, sans erreur ;
- contenu de chaque table comparé par empreinte, puis nombre de contraintes (371), d'index (232) et de politiques d'isolation (38) : **identiques** ;
- `migrate --check` : aucune migration en attente.

Reste à refaire sur le serveur, avec une vraie sauvegarde. **La restauration d'une seule école n'est pas prévue** : la sauvegarde contient toutes les écoles ensemble.
