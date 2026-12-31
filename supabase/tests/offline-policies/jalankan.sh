#!/usr/bin/env bash
# Uji migrasi polis manual di PostgreSQL lokal sementara (tidak menyentuh Supabase).
# Butuh biner PostgreSQL 15+; atur PGBIN bila lokasinya berbeda.
set -euo pipefail
cd "$(dirname "$0")"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/uji-polis-XXXXXX)"
trap '"$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true' EXIT
"$PGBIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -w -l "$DIR/log" start >/dev/null
run() { "$PGBIN/psql" -h "$DIR" -U postgres -q -v ON_ERROR_STOP=1 "$@"; }
run -f 00-dasar.sql -f 01-siklus-bayar.sql
run -f ../../migrations/20270101090000_offline_policies.sql
run -f ../../migrations/20270101090000_offline_policies.sql 2>&1 | grep -v "skipping\|already exists" || true
run -At -f 10-uji.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //'
