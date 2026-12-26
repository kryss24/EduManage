#!/usr/bin/env bash
# Sauvegarde, restaure ailleurs, compare tout (mêmes commandes que docs/deploiement.md, § 3 et 4).
cd "$(dirname "$0")/.." && source ci/lib.sh
SOURCE=ci_source COPY=ci_restauree
FILES=$(mktemp -d)
trap 'drop_db $SOURCE; drop_db $COPY; rm -rf "$FILES"' EXIT

fingerprint() { db "psql -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d $1 -At" < ci/fingerprint.sql; }

echo "== 1. École de démonstration"
new_db $SOURCE; new_db $COPY
manage backend $SOURCE migrate -v 0
manage backend $SOURCE createcachetable
manage backend $SOURCE seed_demo_data --force > /dev/null

echo "== 2. Sauvegarde et restauration"
time db "pg_dump -Fc -U \"\$POSTGRES_USER\" $SOURCE" > "$FILES/essai.dump"
time db "pg_restore --exit-on-error --no-owner -U \"\$POSTGRES_USER\" -d $COPY" < "$FILES/essai.dump"
db "psql -U \"\$POSTGRES_USER\" -d $COPY -c ANALYZE"

echo "== 3. Comparaison"
fingerprint $SOURCE > "$FILES/source"
fingerprint $COPY > "$FILES/copie"
grep -q '^academics_student|[1-9]' "$FILES/source" || fail "Base source vide : rien n'est prouvé"
diff "$FILES/source" "$FILES/copie" || fail "La base restaurée est différente"
echo "Identiques : $(wc -l < "$FILES/source") lignes d'empreinte"

echo "== 4. L'application fonctionne sur la copie"
manage backend $COPY migrate --check
(cd backend && DATABASE_URL=$(url $COPY) "$PYTHON" ../ci/smoke.py)
