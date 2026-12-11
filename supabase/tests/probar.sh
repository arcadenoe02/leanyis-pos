#!/usr/bin/env bash
# Uso: supabase/tests/probar.sh   (requiere Postgres local con usuario postgres)
set -euo pipefail
cd "$(dirname "$0")/../.."
sudo -u postgres psql -q -c "drop database if exists leanyis_test" -c "create database leanyis_test"
args=(-d leanyis_test -q -v ON_ERROR_STOP=1 -f supabase/tests/stub_auth.sql)
for f in supabase/migrations/*.sql; do args+=(-f "$f"); done
args+=(-f supabase/seed.sql -c "grant all on all tables in schema public to authenticated, service_role;" )
for f in supabase/tests/prueba_*.sql; do args+=(-f "$f"); done
sudo -u postgres psql "${args[@]}"
