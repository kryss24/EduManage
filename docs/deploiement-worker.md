# Déployer le processus d'export et d'alertes (`run_worker`)

Les archives de bulletins et les alertes sur les téléphones partent d'un processus séparé de l'API. Il est inclus dans `deploy/production/compose.yml` ([`deploiement-vps.md`](deploiement-vps.md)) ; pour un autre hébergement, voir ci-dessous. Sans lui, tout fonctionne sauf l'export d'une classe, qui reste « en attente », et les alertes sur les téléphones : les parents ne voient les messages que dans EduManage.

## Service à ajouter au fichier compose de production

```yaml
  worker:
    image: <même image et même version que l'API>
    restart: unless-stopped
    command: python manage.py run_worker
    env_file: <le même que l'API>
    stop_grace_period: 60s
    mem_limit: 256m
    healthcheck:
      disable: true
    depends_on:
      db:
        condition: service_healthy
```

- **Variables** : exactement celles de l'API, dont `RECEIPT_SIGNING_KEY` (les réglages de production refusent de démarrer sans elle). `PUSH_PRIVATE_KEY` active les alertes sur les téléphones, avec la même valeur pour l'API et le worker.
- **Aucun port, aucun volume** : la file et les archives sont dans PostgreSQL.
- **Migrations** : elles restent faites par l'API. Au premier déploiement, démarrer le worker après elles ; s'il démarre trop tôt, il s'arrête et `restart` le relance.
- **Arrêt** : `SIGTERM` laisse finir l'export en cours, d'où les 60 secondes.

## Workflow de déploiement

Après la mise à jour de l'image, relancer les deux services ensemble : `docker compose up -d backend worker`. Un worker resté sur l'ancienne version travaillerait avec un ancien schéma de base.

## Fonctionnement

- La file est lue toutes les 2 secondes (`--interval`). `SELECT … FOR UPDATE SKIP LOCKED` empêche deux processus de prendre le même export : en lancer plusieurs est sûr, un seul suffit.
- Si le processus meurt, l'export est repris après 5 minutes sans signe de vie, 3 essais au plus, puis marqué « échec ».
- Les archives expirées sont supprimées toutes les 10 minutes.
- Place en base : environ 40 à 100 Ko par bulletin, pendant 24 h.

## Sans service supplémentaire

`python manage.py run_worker --once` traite la file, supprime les archives expirées et s'arrête. Lancée chaque minute par `cron`, cette commande remplace le service, avec jusqu'à une minute d'attente.

## Alertes sur les téléphones

Le serveur doit pouvoir joindre en HTTPS `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com` et `*.notify.windows.com`. Une alerte est essayée trois fois, à deux minutes d'écart.

`PUSH_PRIVATE_KEY` est créée par `init.sh`. Sur un serveur installé avant `SCRUM-52`, l'ajouter au `.env` :

```sh
echo "PUSH_PRIVATE_KEY=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')" >> .env
```

Sans elle, l'application ne propose pas les alertes. **Ne plus la changer ensuite** : chaque parent devrait les réactiver.

## Surveiller

Un export `PENDING` depuis plus de quelques minutes signifie que le worker est arrêté. Les échecs sont journalisés sous `export_failed` et `export_abandoned`.
