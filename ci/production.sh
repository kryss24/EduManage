#!/usr/bin/env bash
# Joue la vie du serveur de production avec les vrais scripts : ci/production.sh <image>
# Installation, HTTPS, connexion, version cassée, sauvegarde, restauration. Demande age et rclone.
set -euo pipefail
cd "$(dirname "$0")/.."
SOURCE=$1 IMAGE=edumanage-essai-$$
SERVER=$(mktemp -d)
export COMPOSE_PROJECT_NAME=$IMAGE SKIP_PULL=1 HTTP_PORT=18080 HTTPS_PORT=18443
fail() { echo "::error::$1"; exit 1; }
cleanup() {
  status=$?
  cd "$SERVER"
  [ $status = 0 ] || docker compose logs --tail 60 || true
  RELEASE=un docker compose --profile tools down -v --remove-orphans > /dev/null 2>&1 || true
  docker rmi -f "$IMAGE:un" "$IMAGE:illisible" "$IMAGE:casse" > /dev/null 2>&1 || true
  rm -rf "$SERVER"
}
trap cleanup EXIT

# Un dossier à part, comme sur le serveur : le .env de développement n'est jamais lu.
mkdir "$SERVER/docs"
cp -R deploy "$SERVER/"
cp -R docs/rls "$SERVER/docs/"
cp ci/fingerprint.sql "$SERVER/"
docker tag "$SOURCE" "$IMAGE:un"
broken() { printf 'FROM %s:un\nRUN echo %s >> gunicorn.conf.py\n' "$IMAGE" "'$2'" | docker build -q -t "$IMAGE:$1" - > /dev/null; }
broken illisible 'raise SystemExit("illisible exprès")'
# Se charge bien, mais s'arrête en démarrant.
broken casse 'when_ready = lambda server: 1 / 0'
cd "$SERVER"
P=deploy/production

echo "=== 1. Réglages"
$P/init.sh api.localhost app.localhost essai@example.test
[ "$(stat -c %a .env)" = 600 ] || fail ".env lisible par d'autres comptes"
! $P/init.sh a b c 2> /dev/null || fail "init.sh a remplacé des clés existantes"
age-keygen -o private.txt 2> /dev/null
put() { sed -i "s|^$1=.*|$1=$2|" .env; }
put IMAGE "$IMAGE"; put EMAIL_HOST smtp.example.test; put DEFAULT_FROM_EMAIL essai@example.test
put BACKUP_DIR "$SERVER/backups"; put BACKUP_REMOTE "$SERVER/ailleurs"
put BACKUP_PUBLIC_KEY "$(age-keygen -y private.txt)"
put WEB_CONCURRENCY 2; put DB_SHARED_BUFFERS 64MB; put DB_CACHE_SIZE 256MB

echo "=== 2. Première installation"
$P/deploy.sh un
password=$(openssl rand -hex 16)Aa1!
docker compose run --rm -T --no-deps -e SUPERADMIN_EMAIL=chef@example.test -e "SUPERADMIN_PASSWORD=$password" \
  -e SUPERADMIN_NOM=Essai -e SUPERADMIN_PRENOM=Essai backend python manage.py bootstrap_superadmin < /dev/null

call() {
  curl -sk --max-time 20 --resolve api.localhost:18443:127.0.0.1 "$@"
}
login() {
  call -D headers -o answer.json -H 'Content-Type: application/json' \
    --data "{\"email\":\"chef@example.test\",\"password\":\"$password\"}" https://api.localhost:18443/api/auth/login/
  grep -q '"access"' answer.json || fail "connexion refusée : $(cat answer.json)"
}
ready() { [ "$(call -o /dev/null -w '%{http_code}' https://api.localhost:18443/api/ready/)" = 200 ] || fail "API muette"; }

echo "=== 3. Ce que voit Internet"
ready; login
cookie=$(grep -i '^set-cookie: edumanage_refresh=' headers | tr '[:upper:]' '[:lower:]')
for flag in httponly secure samesite=lax; do
  [[ $cookie == *"; $flag"* ]] || fail "cookie de session sans $flag"
done
[ "$(curl -s -o /dev/null -w '%{http_code}' --resolve api.localhost:18080:127.0.0.1 http://api.localhost:18080/api/ready/)" = 308 ] \
  || fail "HTTP n'est pas redirigé vers HTTPS"
for service in db backend worker; do
  published=$(docker inspect -f '{{json .HostConfig.PortBindings}}' "$(docker compose ps -q $service)")
  [ "$published" = '{}' ] || fail "$service est joignable sans passer par Caddy : $published"
done
for service in backend worker; do
  variables=$(docker compose exec -T "$service" env)
  [[ $variables == *RLS_ENFORCED=True* ]] || fail "$service tourne sans isolation des écoles"
  [[ $variables != *DATABASE_MIGRATE_URL* && $variables != *"$(sed -n 's/^POSTGRES_PASSWORD=//p' .env)"* ]] \
    || fail "$service connaît le propriétaire de la base"
done
docker compose exec -T worker python manage.py run_worker --once < /dev/null

echo "=== 4. Versions cassées"
before=$(docker compose ps -q backend)
! $P/deploy.sh illisible > broken.log 2>&1 || fail "la version illisible est jugée bonne"
[ "$(docker compose ps -q backend)" = "$before" ] || fail "l'API a été redémarrée pour une version illisible"
! $P/deploy.sh casse > broken.log 2>&1 || fail "la version cassée est jugée bonne"
grep -q 'la version un est de nouveau en service' broken.log || { cat broken.log; fail "pas de retour arrière"; }
grep -q '^RELEASE=un$' .env || fail "RELEASE désigne la version cassée"
ready; login

echo "=== 5. Sauvegarde chiffrée, restauration, bascule"
touch -d '40 days ago' backups/edumanage-ancienne.dump.age ailleurs/edumanage-ancienne.dump.age
$P/backup.sh
[ -z "$(find backups ailleurs -name '*ancienne*')" ] || fail "les sauvegardes de plus de 30 jours restent"
[ -z "$(find backups -name '.en-cours*')" ] || fail "une sauvegarde en clair traîne"
last=$(find ailleurs -name '*.age' | sort | tail -n 1)
[[ $(head -c 18 "$last") == age-encryption.org ]] || fail "la copie n'est pas chiffrée"
fingerprint() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U edumanage -d "$1" -At < fingerprint.sql; }
$P/restore.sh "$last" private.txt restauree
fingerprint edumanage > before; fingerprint restauree > after
[ -s before ] || fail "base source vide : rien n'est prouvé"
diff before after || fail "la base restaurée est différente"
! $P/restore.sh "$last" private.txt restauree > /dev/null 2>&1 || fail "une base existante a été écrasée"
put DB_NAME restauree
docker compose up -d --wait
docker compose exec -T backend python manage.py check_rls < /dev/null
ready; login
echo "Tout est bon."
