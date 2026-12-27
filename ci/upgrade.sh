#!/usr/bin/env bash
# Met à jour une base remplie, de la version `$1` (dossier du dépôt) à la version actuelle.
#   ci/upgrade.sh /chemin/vers/ancienne-version
# OLD_PYTHON : Python avec les dépendances de l'ancienne version (par défaut, le même).
cd "$(dirname "$0")/.." && source ci/lib.sh
OLD=$(realpath "$1")/backend
NEW=$PWD/backend
BASE=ci_mise_a_jour
# Tables qu'une migration remplit exprès : elles peuvent grandir, jamais perdre une ligne.
# accounts_schoolaccess : un accès par enseignant existant (accounts.0004).
GROWS="accounts_schoolaccess"
trap 'drop_db $BASE >/dev/null' EXIT

counts() { # nombre de lignes de chaque table, sauf les tables techniques de Django
  db "psql -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d $BASE -At -F ' '" <<'SQL'
select format('select %L, count(*) from %I', tablename, tablename) from pg_tables
where schemaname = 'public' and tablename !~ '^(django_|auth_permission)' order by 1 \gexec
SQL
}
as_old() { PYTHON=${OLD_PYTHON:-$PYTHON} "$@"; }

echo "== 1. Ancienne version : tables et données"
new_db $BASE
as_old manage "$OLD" $BASE migrate -v 0
as_old manage "$OLD" $BASE createcachetable
as_old manage "$OLD" $BASE seed_demo_data --force > /dev/null
before=$(counts)
grep -Eq '^academics_student [1-9]' <<< "$before" || fail "Base de départ vide : rien ne serait prouvé"

echo "== 2. Migrations de la nouvelle version"
manage "$NEW" $BASE migrate --plan
time manage "$NEW" $BASE migrate -v 0
manage "$NEW" $BASE migrate --check
after=$(counts)

echo "== 3. Aucune ligne perdue"
lost=$(join -a1 -e- -o 0,1.2,2.2 <(sort <<< "$before") <(sort <<< "$after") | awk -v grows=" $GROWS " '$2 > 0 && $2 != $3 && !(index(grows, " " $1 " ") && $3 > $2)')
[ -z "$lost" ] || fail "Lignes en moins ou en trop (table, avant, après) : $lost"
echo "$(wc -l <<< "$before") tables comparées, $(awk '{n += $2} END {print n}' <<< "$before") lignes"

echo "== 4. Nouvelle version sur la base mise à jour"
(cd "$NEW" && DATABASE_URL=$(url $BASE) "$PYTHON" ../ci/smoke.py)
echo "== 5. Ancienne version sur la même base, comme pendant un déploiement"
(cd "$OLD" && DATABASE_URL=$(url $BASE) "${OLD_PYTHON:-$PYTHON}" "$NEW/../ci/smoke.py")
