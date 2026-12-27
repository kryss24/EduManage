# Installer EduManage sur un serveur (VPS)

Un seul serveur pour l'API et la base ; le frontend reste sur Vercel. Rien n'est encore installé : ce guide et les fichiers de `deploy/production/` préparent la mise en ligne.

> **Écart** : le cahier des charges prévoit Render ou Railway pour l'API. Le VPS a été retenu le 27/12/2026.

```
app.mondomaine.com ──► Vercel (frontend)
api.mondomaine.com ──► serveur
                       ├─ caddy     HTTPS automatique, seul joignable d'Internet
                       ├─ backend   API (gunicorn)
                       ├─ worker    export des bulletins
                       ├─ db        PostgreSQL, sur un réseau sans Internet
                       └─ cron      sauvegarde et nettoyage, chaque nuit
```

| Fichier | Rôle |
|---|---|
| `compose.yml` | Les services |
| `init.sh` | Crée le `.env` du serveur, avec de vrais secrets |
| `deploy.sh <version>` | Met une version en ligne |
| `backup.sh` | Sauvegarde chiffrée |
| `restore.sh` | Restaure dans une base neuve |

Le `docker-compose.yml` de la racine reste réservé au **développement** : il ouvre la base et lance le serveur de test de Django.

## 1. Avant de commencer

- [ ] Un serveur Debian ou Ubuntu : 4 cœurs, 8 Go de mémoire et 80 Go de disque pour environ 200 utilisateurs actifs. C'est une estimation ([`performance.md`](performance.md)).
- [ ] Un nom de domaine. `api.` pointe vers le serveur (enregistrement A), `app.` vers Vercel. **Le même domaine racine pour les deux**, sinon Safari bloque la session.
- [ ] Un compte SMTP pour les e-mails.
- [ ] Un espace de stockage **chez un autre hébergeur** pour les sauvegardes, si possible avec versions conservées : un pirate entré sur le serveur pourrait effacer les copies.
- [ ] Le lieu d'hébergement respecte la loi du pays sur les données personnelles : ce sont des données d'enfants.

## 2. Préparer le serveur (une fois)

1. Connexion SSH par clé seulement, mises à jour de sécurité automatiques.
2. Pare-feu : 22, 80 et 443 ouverts, rien d'autre.
3. Installer [Docker et Compose](https://docs.docker.com/engine/install/), puis `apt install age rclone git`.

## 3. Publier une version

```sh
git tag v1.0.0 && git push origin v1.0.0
```

GitHub construit l'image, joue l'essai complet, puis la publie sous `ghcr.io/kryss24/edumanage-backend:v1.0.0`. **Le serveur n'est pas touché.** La première fois, rendre le paquet public dans GitHub (il ne contient que le code, déjà public), ou lancer `docker login ghcr.io` sur le serveur.

## 4. Première installation

En `root` :

```sh
git clone https://github.com/kryss24/EduManage.git /opt/edumanage && cd /opt/edumanage
git checkout v1.0.0
deploy/production/init.sh api.mondomaine.com app.mondomaine.com moi@mondomaine.com
```

**Clé des sauvegardes**, à créer sur ton ordinateur, jamais sur le serveur :

```sh
age-keygen -o edumanage-sauvegardes.txt    # affiche la clé publique age1…
```

Garder ce fichier en deux endroits sûrs : **sans lui, aucune sauvegarde n'est lisible**. Configurer ensuite la destination avec `rclone config`, en `root`.

Remplir dans `.env` : `EMAIL_*`, `DEFAULT_FROM_EMAIL`, `BACKUP_PUBLIC_KEY`, `BACKUP_REMOTE`. En garder une copie dans un gestionnaire de mots de passe : les sauvegardes ne contiennent pas ces secrets, et sans `RECEIPT_SIGNING_KEY` les reçus déjà remis ne sont plus vérifiables.

```sh
deploy/production/deploy.sh v1.0.0
```

L'isolation des écoles (RLS) est active dès ce moment. Créer le premier super administrateur, avec un mot de passe qui ne reste ni dans le `.env` ni dans l'historique :

```sh
read -rs SUPERADMIN_PASSWORD && export SUPERADMIN_PASSWORD
docker compose run --rm --no-deps -e SUPERADMIN_PASSWORD -e SUPERADMIN_EMAIL=moi@mondomaine.com \
  -e SUPERADMIN_NOM=Nom -e SUPERADMIN_PRENOM=Prenom backend python manage.py bootstrap_superadmin
unset SUPERADMIN_PASSWORD
```

Enfin, les tâches de nuit : `install -o root -g root -m 644 deploy/cron/edumanage /etc/cron.d/edumanage`, puis lancer une fois `deploy/production/backup.sh` et vérifier que la copie est arrivée.

## 5. Mettre à jour

```sh
cd /opt/edumanage && git fetch --tags && git checkout v1.1.0
deploy/production/deploy.sh v1.1.0
```

Le script vérifie que la version se charge, sauvegarde, migre, redémarre, puis attend que l'API réponde. L'API est coupée quelques secondes pendant le redémarrage.

**Si la nouvelle version ne se charge pas**, rien n'est changé. **Si elle se charge mais ne répond pas**, l'ancienne est remise en service, après une coupure d'une à deux minutes : préférer le soir. Les migrations ne sont pas défaites : l'ancienne version doit fonctionner sur la base migrée, ce que la CI vérifie (`backend-upgrade`). Si l'erreur n'apparaît que plus tard, relancer `deploy.sh` avec l'ancienne version.

## 6. Restaurer

La base en service n'est jamais modifiée.

```sh
deploy/production/restore.sh /var/backups/edumanage/edumanage-….dump.age cle-privee.txt edumanage_restauree
```

Contrôler, puis mettre `DB_NAME=edumanage_restauree` dans `.env` et lancer `docker compose up -d --wait`. Effacer la clé privée du serveur ensuite (`shred -u cle-privee.txt`). Ce qui a été saisi après la sauvegarde est perdu : on peut donc perdre **jusqu'à 24 h** de travail.

Serveur perdu : refaire les étapes 2 et 4 avec le `.env` conservé au lieu de `init.sh`, sans la création du super administrateur, puis restaurer.

## 7. Surveiller

| Quoi | Comment |
|---|---|
| L'API répond | Un service externe qui appelle `https://api.mondomaine.com/api/ready/` chaque minute |
| Sauvegarde de la nuit | `journalctl -t edumanage-cron -p err --since -2d` ne doit rien afficher |
| État et journaux | `docker compose ps`, `docker compose logs --tail 100 backend` |
| Place sur le disque | `df -h` |

**Une fois par trimestre**, restaurer vraiment une sauvegarde : c'est le seul moyen de savoir que la clé est la bonne.

## 8. Préproduction

Un second petit serveur, installé de la même façon avec ses propres domaines et secrets, et `SENTRY_ENVIRONMENT=preproduction` dans `.env`. Seulement des données fictives, jamais une copie des vraies écoles.

## 9. Ce qui reste à faire

- Connecter le frontend au backend : il utilise encore des données simulées. Autoriser alors l'adresse de l'API dans `connect-src` ([`site-public.md`](site-public.md)).
- Faire vérifier par un juriste les autorisations prévues par la loi camerounaise 2024/017, dont l'hébergement à l'étranger, **avant** toute donnée réelle d'élève.
- Rejouer l'essai à 200 utilisateurs sur le vrai serveur.
- Vérifier l'offre Vercel : l'offre gratuite ne couvre pas, à notre connaissance, un usage commercial.

## Essayer sans serveur

`ci/production.sh <image>` joue tout ce guide sur une machine de développement avec Docker, `age` et `rclone`, puis efface tout. La CI le lance quand ces fichiers changent.
