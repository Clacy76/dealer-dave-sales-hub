#!/usr/bin/env bash
# Builds a throwaway PostgreSQL under /tmp/service-qr-pg (never the application database), applies the lot-traffic migrations plus the
# unapplied Service QR proposal, then runs the ORIGINAL lot-traffic fixture unchanged (existing gates, privacy and counts) and the Service QR fixture.
set -euo pipefail
DIR=/tmp/service-qr-pg; PORT=55444
[ -n "${PG_BIN:-}" ] && PATH="$PG_BIN:$PATH"
AS=(); [ "$(id -u)" = 0 ] && AS=(setpriv --reuid=nobody --regid=nogroup --clear-groups env HOME=/tmp PATH="$PATH")
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null 2>&1 || true
rm -rf "$DIR"; mkdir -p "$DIR/sock"; [ "$(id -u)" = 0 ] && chown -R nobody "$DIR"
"${AS[@]}" initdb -D "$DIR/data" -U lovable -A trust >/dev/null
"${AS[@]}" pg_ctl -D "$DIR/data" -o "-k $DIR/sock -p $PORT -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
P=(env -u PGHOST -u PGPASSWORD -u PGUSER -u PGDATABASE -u PGPORT psql -h "$DIR/sock" -p "$PORT" -U lovable -d postgres -X -v ON_ERROR_STOP=1 -q)
for F in tests/sql/support_local_setup.sql tests/sql/lead_delete_local_setup.sql tests/sql/lot_traffic_local_setup.sql tests/sql/service_qr_traffic_local_setup.sql; do "${P[@]}" -f "$F"; done
for M in drizzle/migrations/*lot_traffic*.sql docs/remediation/15-service-qr-traffic.sql; do sed 's/--> statement-breakpoint//' "$M" | "${P[@]}" -f -; done
"${P[@]}" -At -f src/lib/traffic/authorization.fixture.sql
"${P[@]}" -At -f src/lib/traffic/service-qr.fixture.sql
"${AS[@]}" pg_ctl -D "$DIR/data" stop -m fast >/dev/null
