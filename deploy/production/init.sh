#!/usr/bin/env bash
# Crée le .env du serveur : init.sh <domaine de l'API> <domaine du site> <adresse de contact>
# shellcheck source=deploy/production/lib.sh
source "$(dirname "$0")/lib.sh" nouveau
[ $# -eq 3 ] || fail "usage : init.sh api.mondomaine.com app.mondomaine.com moi@mondomaine.com"
[ ! -e .env ] || fail ".env existe déjà : ses clés ne doivent pas être remplacées"

set_value() { sed -i "s|^$1=.*|$1=$2|" "$draft"; }
draft=$(mktemp .env.XXXXXX)
trap 'rm -f "$draft"' EXIT
cp deploy/production/env.example "$draft"
set_value API_DOMAIN "$1"
set_value APP_DOMAIN "$2"
set_value ACME_EMAIL "$3"
for name in SECRET_KEY JWT_SIGNING_KEY RECEIPT_SIGNING_KEY POSTGRES_PASSWORD APP_DB_PASSWORD; do
  # En hexadécimal : aucun caractère à protéger dans une adresse de base de données.
  set_value "$name" "$(openssl rand -hex 32)"
done
# Clé des alertes sur les téléphones : 32 octets, dans l'écriture que ce format demande.
set_value PUSH_PRIVATE_KEY "$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')"
mv "$draft" .env
echo ".env créé. Reste à remplir : EMAIL_*, DEFAULT_FROM_EMAIL et BACKUP_*."
echo "Garder une copie de ce fichier hors du serveur : les sauvegardes ne le contiennent pas."
