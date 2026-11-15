# DealerSync photo repair — November 15, 2026

## Verified current database
- HiLine: 233 available vehicles, 1 hidden; 0 vehicle photo rows, 0 approved-photo vehicles, 0 private HiLine photo objects.
- Owner ASSIGNED: dealership owner membership exists. No grants changed.
- No HiLine feed source, feed runs, deployed photo transfer tables or photo transfer RPCs.
- Last inventory commit: November 12, 06:25:42 UTC. Saved mapping includes VIN, Stock #, Year, Make, Model, etc., but no photo column. Raw source CSV is not retained by this import.
- No current `dealersync-dealeriq.csv` attachment or secure Cloudways/feed credential is available. Historical owner-local count of 12,556 URLs is NOT a current verified feed count.

## Rights no longer blocked
Curtis reports Alex Garcia's November 13 written confirmation: download/store/display permitted, no provider rate restrictions, URLs valid until dealer deletes or vehicle sold/removed. The owner screen now reports these rights correctly. Exact source host remains images.dealersync.com; other hosts are not automatically authorized.

## Implemented repairs (preview)
- Current CSV manifest refuses incomplete rows and conflicting dealer/VIN/stock identities.
- Snapshot photo parser supports JSON arrays/comma/pipe/semicolon/newline URL boundaries and preserves galleries up to 100 rather than silently dropping after 40. Oversized cells reject entirely.
- Covers/gallery phase sizes derive from actual manifest; the first canary still requires 3 different vehicles.
- Existing isolated pinned-TLS sanitizer retries three times, saves redacted failure receipts, resumes verified completed files, and normalizes EXIF orientation before removing metadata.
- Uploader returns failed claims (including missing local files) to the existing durable retry contract rather than abandoning the lease; signed byte intake accepts that authenticated failure action.
- Unapplied SQL proposal accepts current phase counts and rejects expired/invalid failure leases. No shared schema changes applied.
- Customer QR and Dave facts stop exposing/signing galleries for hidden/sold/removed/deleted/archived or non-public vehicles. Retained photos/history are not destroyed.

## Not implemented or validated live
- Current actual feed schema/photo fields and real image downloads cannot be tested without the current CSV or securely provisioned source access.
- Photo tables/RPCs, trusted helper secret, durable source provisioning, isolated real storage/commit validation, public thumbnail/gallery QA and periodic processing are not deployed. Intake remains 503-locked.
- A scheduler alone cannot fetch the Cloudways CSV or execute the isolated image sanitizer. No fake cron or disabled schedule was created.
- Changed-content-at-same-URL refresh, durable incremental source manifests, stale-association reconciliation and an operator-safe resume action still need implementation/isolated validation. This is not a complete bulk importer.
- No retention duration was supplied; photos are hidden with unavailable inventory, never hard-deleted. A timed purge policy was not invented.
- No real vehicle galleries or counts improved; no imports, staff notifications, legacy changes or publishing.

## Next required input and validation
Upload the current `dealersync-dealeriq.csv` privately, or securely provision the approved read-only feed pickup. Do not paste credentials or private source URLs into chat. Then validate actual headers and exact identities, provision/validate the existing intake in isolation, run a three-cover canary, inspect the resulting real galleries and recheck counts before any deployment or scheduling.

Owner review screen (preview changes not published): https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/integrations

## Tests actually run
- 73 affected TypeScript tests passed; 10 isolated Python tests passed. No real image network request or storage write.
- Signed-in owner screen checked at desktop and 390px mobile; source-rights confirmation visible, no horizontal overflow or browser page errors. Intake returned 503 as expected.
- Latest automatic compilation entry: build OK at 16:42:49 UTC. Earlier errors were corrected.
- Modified SQL proposal was not applied or rerun against a disposable database this turn. Real source/storage/gallery end-to-end remains unverified.