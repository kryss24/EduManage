#!/usr/bin/env bash
# Installe un outil pour la CI après vérification de son empreinte :
#   ci/install.sh <nom> <sha256> <adresse du .tar.gz>
set -euo pipefail
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
curl -sSfL --retry 3 -o "$archive" "$3"
echo "$2  $archive" | sha256sum -c --quiet -
sudo tar -xzf "$archive" -C /usr/local/bin "$1"
