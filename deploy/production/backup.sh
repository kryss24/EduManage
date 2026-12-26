#!/usr/bin/env bash
# Sauvegarde chiffrée, gardée 30 jours ici et chez un autre hébergeur.
# shellcheck source=deploy/production/lib.sh
source "$(dirname "$0")/lib.sh"
KEEP_DAYS=30
key=$(setting BACKUP_PUBLIC_KEY) folder=$(setting BACKUP_DIR) remote=$(setting BACKUP_REMOTE)
[[ $key == age1* ]] || fail "BACKUP_PUBLIC_KEY doit être une clé publique age (age1…)"
[ -n "$folder" ] || fail "BACKUP_DIR est vide"
mkdir -p "$folder"

name=edumanage-$(date -u +%Y-%m-%dT%H%M%SZ).dump.age
work=$(mktemp -d "$folder/.en-cours.XXXXXX")
trap 'rm -rf "$work"' EXIT

# Super-utilisateur : la Row-Level Security cacherait des lignes au rôle de l'API.
docker compose exec -T db pg_dump -Fc -U edumanage "$(setting DB_NAME)" > "$work/clair" < /dev/null
# Une sauvegarde illisible doit échouer aujourd'hui, pas le jour où elle sert.
docker compose exec -T db pg_restore --list < "$work/clair" | grep 'TABLE DATA public accounts_user ' > /dev/null \
  || fail "la sauvegarde ne contient pas les comptes"
age -r "$key" -o "$work/$name" "$work/clair"
mv "$work/$name" "$folder/$name"
echo "Sauvegarde : $folder/$name ($(du -h "$folder/$name" | cut -f1))"

# Les anciennes ne partent qu'une fois la nouvelle en place.
if [ -n "$remote" ]; then
  rclone copyto "$folder/$name" "$remote/$name"
  rclone delete "$remote" --min-age "${KEEP_DAYS}d" --include 'edumanage-*.dump.age'
  echo "Copie hors du serveur : $remote/$name"
else
  echo "ATTENTION : BACKUP_REMOTE est vide, aucune copie hors du serveur" >&2
fi
find "$folder" -maxdepth 1 -name 'edumanage-*.dump.age' -mtime "+$KEEP_DAYS" -delete
