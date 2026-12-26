#!/usr/bin/env bash
# Démarre l'image de production comme sur le serveur : ci/boot_image.sh <image>
set -euo pipefail
IMAGE=$1
NAME=edumanage-ci-$$
fail() { echo "::error::$1"; docker logs --tail 40 "$NAME-api" 2>&1 || true; exit 1; }
cleanup() {
  docker rm -f "$NAME-api" "$NAME-db" > /dev/null 2>&1 || true
  docker network rm "$NAME" > /dev/null 2>&1 || true
}
trap cleanup EXIT

# Valeurs factices : la base disparaît à la fin.
SETTINGS=(
  -e DJANGO_SETTINGS_MODULE=config.settings.prod -e DEBUG=False
  -e "SECRET_KEY=$(openssl rand -hex 32)" -e "JWT_SIGNING_KEY=$(openssl rand -hex 32)"
  -e "RECEIPT_SIGNING_KEY=$(openssl rand -hex 32)" -e AUTH_COOKIE_SECURE=True
  -e ALLOWED_HOSTS=example.test -e CORS_ALLOWED_ORIGINS=https://example.test
  -e "DATABASE_URL=postgres://ci:ci@$NAME-db:5432/ci"
)
run() { docker run --rm --network "$NAME" "${SETTINGS[@]}" "$IMAGE" "$@"; }

echo "== 1. Contenu de l'image"
[ "$(docker run --rm "$IMAGE" id -u)" != 0 ] || fail "L'image tourne en administrateur (root)"
secrets=$(docker run --rm "$IMAGE" find /app -name '.env*' -o -name '*.pem' -o -name '*.dump')
[ -z "$secrets" ] || fail "Fichiers à ne pas livrer : $secrets"

echo "== 2. Base vide, puis migrations"
docker network create "$NAME" > /dev/null
docker run -d --name "$NAME-db" --network "$NAME" \
  -e POSTGRES_USER=ci -e POSTGRES_PASSWORD=ci -e POSTGRES_DB=ci postgres:16 > /dev/null
for _ in $(seq 30); do
  # Par le réseau : le serveur provisoire du premier démarrage n'écoute pas encore dessus.
  docker exec "$NAME-db" pg_isready -q -h "$NAME-db" -U ci && break
  sleep 1
done
run python manage.py migrate -v 0
run python manage.py createcachetable

echo "== 3. Serveur de production"
docker run -d --name "$NAME-api" --network "$NAME" -p 127.0.0.1::8000 "${SETTINGS[@]}" "$IMAGE" > /dev/null
ADDRESS=$(docker port "$NAME-api" 8000 | head -1)
get() { curl -s -m 5 -o /dev/null -w '%{http_code} %{content_type}' -H 'Host: example.test' -H 'X-Forwarded-Proto: https' "http://$ADDRESS$1" || true; }
for _ in $(seq 30); do
  [[ $(get /api/ready/) == 200* ]] && break
  sleep 1
done
expect() {
  answer=$(get "$1")
  # shellcheck disable=SC2053 # le second membre est un modèle
  [[ $answer == $2 ]] || fail "$1 : « $answer » au lieu de « $2 »"
  echo "$1 : $answer"
}
expect /api/ready/ '200 application/json*'
expect /api/health/ '200 application/json*'
expect /api/students/ '401 application/json*'
expect /api/inconnu/ '404 application/json*'
expect /admin/ '404*'
expect /api/schema/ '404*'
