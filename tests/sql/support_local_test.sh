#!/usr/bin/env bash
# Builds a throwaway PostgreSQL under /tmp/support-pg (never the application database), applies the support migration and runs the fixture.
set -euo pipefail
DIR=/tmp/support-pg; PORT=55441
# PG_BIN: a full PostgreSQL bin folder, e.g. from `nix shell nixpkgs#postgresql_17 -c bash -c 'dirname $(which initdb)'`.
[ -n "${PG_BIN:-}" ] && PATH="$PG_BIN:$PATH"
# Every support migration, in order (pass files explicitly to test a proposal before it is applied).
MIGRATIONS=("$@"); [ ${#MIGRATIONS[@]} -eq 0 ] && MIGRATIONS=(drizzle/migrations/*support_tickets*.sql)
# PostgreSQL refuses to run as root, so the throwaway server runs as "nobody" when the shell is root.
AS=(); [ "$(id -u)" = 0 ] && AS=(setpriv --reuid=nobody --regid=nogroup --clear-groups env HOME=/tmp PATH="$PATH")
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null 2>&1 || true
rm -rf "$DIR"; mkdir -p "$DIR/sock"; [ "$(id -u)" = 0 ] && chown -R nobody "$DIR"
"${AS[@]}" initdb -D "$DIR/data" -U lovable -A trust >/dev/null
"${AS[@]}" pg_ctl -D "$DIR/data" -o "-k $DIR/sock -p $PORT -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
P=(env -u PGHOST -u PGPASSWORD -u PGUSER -u PGDATABASE -u PGPORT psql -h "$DIR/sock" -p "$PORT" -U lovable -d postgres -X -v ON_ERROR_STOP=1 -q)
"${P[@]}" -f tests/sql/support_local_setup.sql
for M in "${MIGRATIONS[@]}"; do sed 's/--> statement-breakpoint//' "$M" | "${P[@]}" -f -; done
"${P[@]}" -At -f src/lib/support/authorization.fixture.sql
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null
