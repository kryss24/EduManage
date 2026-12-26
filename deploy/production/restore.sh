#!/usr/bin/env bash
# Restaure dans une base NEUVE, sans toucher à celle en service :
#   restore.sh <sauvegarde.dump.age> <fichier de la clé privée> <nom de la nouvelle base>
# shellcheck source=deploy/production/lib.sh
source "$(dirname "$0")/lib.sh"
[ $# -eq 3 ] || fail "usage : restore.sh <sauvegarde> <clé privée> <nouvelle base>"
[[ $3 =~ ^[a-z][a-z0-9_]*$ ]] || fail "nom de base invalide : $3"
docker compose up -d --wait db

say "1. Rôle de l'API (nécessaire aux droits contenus dans la sauvegarde)"
super postgres -q << 'SQL'
SELECT 'CREATE ROLE edumanage_app LOGIN'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'edumanage_app') \gexec
\getenv password APP_DB_PASSWORD
ALTER ROLE edumanage_app PASSWORD :'password';
SQL

say "2. Restauration dans $3"
# Échoue si la base existe : rien n'est jamais écrasé.
docker compose exec -T db createdb -U edumanage "$3" < /dev/null
age -d -i "$2" "$1" | docker compose exec -T db pg_restore --exit-on-error --no-owner -U edumanage -d "$3"
# Sans statistiques, PostgreSQL choisit de très mauvais plans.
super "$3" -q -c ANALYZE

echo "Base $3 prête : $(super "$3" -At -c 'SELECT count(*) FROM tenants_school') école(s)."
echo "Pour la mettre en service : DB_NAME=$3 dans .env, puis docker compose up -d --wait."
