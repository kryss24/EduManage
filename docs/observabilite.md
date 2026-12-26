# Observabilité : erreurs, journaux et sondes

## 1. Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `SENTRY_DSN` | vide | Adresse du projet Sentry. **Vide : Sentry n'est pas démarré, rien n'est envoyé** |
| `RELEASE` | vide | Version déployée (étiquette ou SHA Git), pour savoir quand une erreur est apparue |
| `SENTRY_ENVIRONMENT` | `production` | Sépare la production des essais |
| `SENTRY_TRACES_SAMPLE_RATE` | `0.01` | Part des requêtes dont la durée est envoyée (1 %) |

Sentry n'est branché que dans `config.settings.prod`.

## 2. Ce que Sentry reçoit

Reçu : type de l'erreur, pile d'appels (fichiers et lignes de code), méthode et adresse sans ses paramètres, version, identifiants de la requête, de l'école et de l'utilisateur.

| Jamais envoyé | Comment |
|---|---|
| Corps des requêtes, en-têtes (`Authorization`, cookies), adresse IP | Retirés de chaque événement |
| Paramètres d'URL (`?search=Ngono`) | Retirés |
| **Message de l'erreur** | Remplacé par `[masqué]` : il recopie souvent la valeur refusée, donc un nom |
| Variables locales de la pile | Désactivées, et retirées une seconde fois |
| E-mails, téléphones, jetons, mots de passe ailleurs dans l'événement | Masqués (`apps.core.redaction`) |

Le message complet reste dans les journaux du serveur : le retrouver avec `request_id`. Tests : `tests/core/test_monitoring.py`, qui examine ce qui quitterait réellement le serveur.

## 3. Journaux

En production, une ligne JSON par événement, sur la sortie standard du conteneur.

```json
{"timestamp": "2026-12-26T09:44:01+0100", "level": "INFO", "logger": "request",
 "message": "GET /api/students/ 200 38 ms", "request_id": "3f2504e04f8941d3…",
 "event": "request", "method": "GET", "route": "api/students/", "status": 200,
 "duration_ms": 38, "user": "…uuid…", "school": "…uuid…"}
```

- **`request_id`** figure sur toutes les lignes d'une même requête, et dans l'en-tête `X-Request-ID` de la réponse. Le client peut fournir le sien (8 à 64 lettres, chiffres, `.`, `_`, `-`) ; sinon, il est créé.
- **Jamais** : corps, paramètres d'URL, en-têtes. Adresses, téléphones, jetons et détails PostgreSQL qui échapperaient au code sont masqués par le formateur JSON.
- Un nom de personne ne se reconnaît pas dans un texte : ne jamais en écrire dans un message de journal.
- Niveaux : `INFO` jusqu'aux 4xx, `WARNING` pour une réponse 5xx, `ERROR` avec la pile d'appels pour l'erreur elle-même.
- Les sondes ne sont notées que si elles échouent.

Exemples de lecture :

```sh
docker compose logs backend --no-log-prefix | jq 'select(.duration_ms > 1000) | {route, duration_ms, school}'
docker compose logs backend --no-log-prefix | jq 'select(.request_id == "3f2504e0…")'
```

## 4. Sondes

| Route | Vérifie | À utiliser pour |
|---|---|---|
| `GET /api/health/` | L'API répond, la base aussi | Redémarrer un conteneur bloqué |
| `GET /api/ready/` | Base joignable, **migrations appliquées**, compteurs de limitation de débit utilisables | Envoyer ou non du trafic après un déploiement |

`/api/ready/` répond `200 {"status": "ready"}` ou `503 {"status": "unavailable"}`, sans la cause ; celle-ci est dans le journal (`readiness_failed`, champ `check`). Ces deux routes sont publiques et sans limitation de débit : si possible, ne pas les exposer sur Internet.

En production, une sonde interne en HTTP doit envoyer `X-Forwarded-Proto: https`, sinon elle reçoit une redirection vers HTTPS.

## 5. À surveiller

| Signe | Sens |
|---|---|
| `status` ≥ 500 | Erreur ; détail dans Sentry et sous le même `request_id` |
| `duration_ms` > 1000 répété sur une `route` | Requête lente, ou serveur trop chargé |
| `readiness_failed` | Migration oubliée, ou base injoignable |
| `background_task_failed`, `export_failed` | E-mail non parti, export en échec |
| `rls_admin_context` inhabituel | Lecture au-delà d'une école |
