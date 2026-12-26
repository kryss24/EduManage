# shellcheck shell=bash
# Fonctions communes. DB_CONTAINER : conteneur PostgreSQL ; DATABASE_URL : base qui y tourne.
set -euo pipefail
: "${DB_CONTAINER:?conteneur PostgreSQL}" "${DATABASE_URL:?}"
PYTHON=${PYTHON:-python}
export SEED_USER_PASSWORD=${SEED_USER_PASSWORD:-Controle-de-la-CI-2026}

# Commande dans le conteneur de la base, avec son propre super-utilisateur.
db() { docker exec -i "$DB_CONTAINER" sh -c "$1"; }
url() { echo "${DATABASE_URL%/*}/$1"; }
new_db() { db "dropdb --if-exists -U \"\$POSTGRES_USER\" $1 && createdb -U \"\$POSTGRES_USER\" $1"; }
drop_db() { db "dropdb --if-exists -U \"\$POSTGRES_USER\" $1"; }
# manage <dossier backend> <base> <commande…>
manage() { (cd "$1" && shift && DATABASE_URL=$(url "$1") && export DATABASE_URL && shift && "$PYTHON" manage.py "$@"); }
fail() { echo "::error::$1"; exit 1; }
