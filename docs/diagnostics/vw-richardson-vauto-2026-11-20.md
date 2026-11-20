# Clay Cooley VW Richardson — vAuto MP14690 start check (2026-11-20)
Tenant: 9a8a1f4c-9214-4462-a0f4-74ce194f03f6 (Clay Cooley Volkswagen of Richardson).
Findings (read-only):
- feed_sources for this dealership: none. Vehicles: 0.
- No SFTP/Cloudways credential is available to this workspace or app; the one stored feed secret belongs to another source and was not used.
- 159.65.248.5:22 accepts TCP connections; no login attempted, so /public_html/vauto, MP14690 file name, timestamp, rows, VIN/stock, price and photo coverage are UNVERIFIED.
- LIVE_FEED_INGESTION_ENABLED=false; staged receiver/Cloudways bridge are not provisioned.
Changes: none to code, data, gates, schedules or other dealer feeds. No import performed.
Unblock: owner exports one MP14690 file from /public_html/vauto (via Cloudways file manager) and runs it through Integrations → Shadow CSV check for this store, or uploads it to chat for dry-run review; then mapping approval and separate activation.
