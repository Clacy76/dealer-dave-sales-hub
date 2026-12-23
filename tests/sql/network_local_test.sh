#!/usr/bin/env bash
# Builds a throwaway PostgreSQL under /tmp/network-pg (never the application database), applies My Garage plus the unapplied
# marketplace network proposal and runs the fixture.
set -euo pipefail
DIR=/tmp/network-pg; PORT=55447
# PG_BIN: a full PostgreSQL bin folder, e.g. from `nix shell nixpkgs#postgresql_17 -c bash -c 'dirname $(which initdb)'`.
[ -n "${PG_BIN:-}" ] && PATH="$PG_BIN:$PATH"
AS=(); [ "$(id -u)" = 0 ] && AS=(setpriv --reuid=nobody --regid=nogroup --clear-groups env HOME=/tmp PATH="$PATH")
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null 2>&1 || true
rm -rf "$DIR"; mkdir -p "$DIR/sock"; [ "$(id -u)" = 0 ] && chown -R nobody "$DIR"
"${AS[@]}" initdb -D "$DIR/data" -U lovable -A trust >/dev/null
"${AS[@]}" pg_ctl -D "$DIR/data" -o "-k $DIR/sock -p $PORT -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
P=(env -u PGHOST -u PGPASSWORD -u PGUSER -u PGDATABASE -u PGPORT psql -h "$DIR/sock" -p "$PORT" -U lovable -d postgres -X -v ON_ERROR_STOP=1 -q)
for F in tests/sql/support_local_setup.sql tests/sql/lead_delete_local_setup.sql tests/sql/lot_traffic_local_setup.sql tests/sql/garage_local_setup.sql tests/sql/network_local_setup.sql; do "${P[@]}" -f "$F"; done
# Employer enrollment alone first (the applied release), then the still-unapplied wider network on top of it.
for M in drizzle/migrations/*shopper_garage*.sql "${EMPLOYER_SQL:-drizzle/migrations/0159_network_employer_enrollment.sql}"; do sed 's/--> statement-breakpoint//' "$M" | "${P[@]}" -f -; done
"${P[@]}" -At -f src/lib/network/employer.fixture.sql
"${P[@]}" -f docs/remediation/16-marketplace-network.sql
"${P[@]}" -At -f src/lib/network/network.fixture.sql
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null
