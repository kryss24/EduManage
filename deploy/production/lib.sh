# shellcheck shell=bash
# Commun aux scripts : se place à la racine du projet et lit le .env sans l'exécuter.
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

say() { echo "== $*"; }
fail() { echo "ERREUR : $*" >&2; exit 1; }
# setting <NOM> : valeur du .env, vide si absente
setting() { sed -n "s/^$1=//p" .env | tail -n 1; }
# Requête dans la base : super <base> [options de psql]
super() { local name=$1; shift; docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U edumanage -d "$name" "$@"; }

[ -f .env ] || [ "${1:-}" = nouveau ] || fail "pas de .env : lancer d'abord deploy/production/init.sh"
if [ -f .env ] && [ "$(setting COMPOSE_FILE)" != deploy/production/compose.yml ]; then
  fail "ce .env n'est pas celui de la production (COMPOSE_FILE)"
fi
