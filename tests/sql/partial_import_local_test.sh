#!/usr/bin/env bash
# Builds a throwaway PostgreSQL under /tmp/partial-import-pg (never the application database), loads stand-ins plus the live importer body,
# applies the partial-import migration and runs the fixture.
set -euo pipefail
DIR=/tmp/partial-import-pg; PORT=55446
# PG_BIN: a full PostgreSQL bin folder, e.g. from `nix shell nixpkgs#postgresql_17 -c bash -c 'dirname $(which initdb)'`.
[ -n "${PG_BIN:-}" ] && PATH="$PG_BIN:$PATH"
MIGRATIONS=("$@"); [ ${#MIGRATIONS[@]} -eq 0 ] && MIGRATIONS=(drizzle/migrations/*inventory_import_partial*.sql)
AS=(); [ "$(id -u)" = 0 ] && AS=(setpriv --reuid=nobody --regid=nogroup --clear-groups env HOME=/tmp PATH="$PATH")
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null 2>&1 || true
rm -rf "$DIR"; mkdir -p "$DIR/sock"; [ "$(id -u)" = 0 ] && chown -R nobody "$DIR"
"${AS[@]}" initdb -D "$DIR/data" -U lovable -A trust >/dev/null
"${AS[@]}" pg_ctl -D "$DIR/data" -o "-k $DIR/sock -p $PORT -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
P=(env -u PGHOST -u PGPASSWORD -u PGUSER -u PGDATABASE -u PGPORT psql -h "$DIR/sock" -p "$PORT" -U lovable -d postgres -X -v ON_ERROR_STOP=1 -q)
"${P[@]}" -f tests/sql/partial_import_local_setup.sql
for M in "${MIGRATIONS[@]}"; do sed 's/--> statement-breakpoint//' "$M" | "${P[@]}" -f -; done
"${P[@]}" -At -f src/lib/inventory/partial-import.fixture.sql
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null
