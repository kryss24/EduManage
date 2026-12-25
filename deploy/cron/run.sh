#!/bin/sh
# Lance une commande Django dans le conteneur de l'API et journalise le résultat.
# Usage : run.sh <commande> [options]
set -u

command=${1:?"Usage : run.sh <commande> [options]"}
cd "${EDUMANAGE_DIR:?"EDUMANAGE_DIR n'est pas défini"}" || exit 1

# Un seul passage à la fois : le verrou est rendu à la fin du processus.
exec 9>"${LOCK_DIR:-/run/lock}/edumanage-$command.lock" || exit 1
if ! flock -n 9; then
    logger -t edumanage-cron -p user.warning "$command : déjà en cours, passage ignoré"
    exit 0
fi

output=$(docker compose exec -T "${BACKEND_SERVICE:-backend}" python manage.py "$@" 2>&1)
status=$?
if [ "$status" -eq 0 ]; then
    logger -t edumanage-cron -p user.info "$command : $output"
else
    logger -t edumanage-cron -p user.err "$command : échec ($status) : $output"
fi
exit "$status"
