#!/usr/bin/env bash
# Met une version en ligne : deploy.sh <version>
# Sauvegarde, migre, redémarre, vérifie ; revient à l'ancienne version si l'API ne répond pas.
# shellcheck source=deploy/production/lib.sh
source "$(dirname "$0")/lib.sh"
NEW=${1:?"usage : deploy.sh <version>"}
[[ $NEW =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]*$ ]] || fail "version invalide : $NEW"
OLD=$(setting RELEASE)
export RELEASE=$NEW

exec 9> .deploy.lock
flock -n 9 || fail "une mise en ligne est déjà en cours"

start() { docker compose up -d --wait --wait-timeout 180 db backend worker caddy; }

say "1. Image $NEW"
[ "${SKIP_PULL:-}" = 1 ] || docker compose pull --quiet
# Réglages refusés ou code illisible : on s'arrête ici, l'ancienne version tourne toujours.
docker compose run --rm -T --no-deps backend gunicorn config.wsgi:application --check-config < /dev/null \
  || fail "la version $NEW refuse de se charger ; rien n'a été changé"
docker compose up -d --wait db

if [ -n "$OLD" ]; then
  say "2. Sauvegarde"
  deploy/production/backup.sh
else
  say "2. Première installation : rien à sauvegarder"
fi

say "3. Migrations et rôle de l'API"
docker compose run --rm -T migrate < /dev/null
database=$(setting DB_NAME)
super "$database" -q < docs/rls/roles.sql
# \getenv : le mot de passe n'apparaît ni dans les processus ni dans l'historique.
super "$database" -q << 'SQL'
\getenv password APP_DB_PASSWORD
ALTER ROLE edumanage_app PASSWORD :'password';
SQL
docker compose run --rm -T --no-deps backend python manage.py check_rls < /dev/null

say "4. Redémarrage"
if ! start; then
  docker compose logs --tail 40 backend worker >&2 || true
  [ -n "$OLD" ] || fail "la version $NEW ne démarre pas"
  say "Échec : retour à la version $OLD"
  RELEASE=$OLD start || fail "l'ancienne version $OLD ne redémarre pas non plus"
  fail "la version $NEW ne démarre pas ; la version $OLD est de nouveau en service"
fi

sed -i "s|^RELEASE=.*|RELEASE=$NEW|" .env
say "Version $NEW en service"
