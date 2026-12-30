#!/usr/bin/env bash
# Menguji berkas migrasi pembukuan di Postgres LOKAL yang kosong. Tidak pernah
# menyentuh database SurePath: skrip menolak alamat selain mesin ini.
#   PGHOST=/tmp/pg PGPORT=5544 PGUSER=postgres supabase/tests/accounting/jalankan.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
case "${PGHOST:-}" in /*|localhost|127.0.0.1) ;; *) echo "PGHOST harus Postgres lokal"; exit 1;; esac
db="acc_test_$$"
createdb "$db"; trap 'dropdb --if-exists "$db" >/dev/null 2>&1 || true' EXIT
export PGOPTIONS="-c client_min_messages=warning"
run() { psql -v ON_ERROR_STOP=1 -q -X -d "$db" -f "$1" >/dev/null; }
run supabase/tests/accounting/00_stub.sql
# Dua kali: setiap berkas harus aman diulang.
for putaran in 1 2; do for f in supabase/migrations/2026123[0-9]*_accounting_*.sql; do run "$f"; done; done
for t in supabase/tests/accounting/[1-9]*.sql; do run "$t"; echo "lulus  $(basename "$t")"; done
