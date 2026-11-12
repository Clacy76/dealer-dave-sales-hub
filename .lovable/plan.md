# HiLine DealerSync Cloudways bridge — minimal next step

## Status today (verified in source)
Implemented (preview only, not live):
- Provider-neutral CSV snapshot validation (`snapshot.ts`), Cloudways evidence policy (`cloudways.ts`), offline read-only evidence script (`scripts/cloudways-receipt-evidence.py`).
- Signed HTTPS receiver pattern + HMAC check (`direct-stage.server.ts`, `/api/public/feeds/$sourceId`) — release-locked, returns 503.
- Shadow comparison tooling (`shadow-compare.ts`, `scripts/compare-shadow.ts`).

Missing:
- No HiLine feed source or per-dealer credential issued.
- No private feed-staging storage bucket; receiver writes nothing.
- No SFTP library/adapter; no bridge running on Cloudways.
- Real CSV columns never validated; no shadow comparison run on real data.
- No live connectivity to 104.236.67.76 has been made or claimed.

## Safe minimal next action (owner-performed, zero server changes)
1. Owner opens the existing SFTP client read-only, confirms `public_html/data/dealersync-dealeriq.csv` path, size, modified time. No upload/rename/chmod.
2. Owner downloads one copy locally and uploads it to DealerIQ 2.0 via a new **owner-only "Shadow CSV check"** in Integrations.

## What I would build (one small step)
- Shadow CSV check panel (HiLine owner + MFA only): reads the file in the browser/server function, runs existing `snapshot` validation + column mapping + `shadow-compare` against current HiLine inventory, shows a report (row count, VIN/stock dupes, missing columns, adds/changes/would-archive counts).
- Writes only an audit row with file hash and summary — no inventory changes, no stored CSV contents, no photo fetches.
- Tests: mapping on fixture CSV, wrong-dealer rejection, no-write assertion.

## Explicitly out of scope
Cloudways/legacy DealerIQ/DealerSync changes, SFTP login, secrets, schedules, receiver unlock, imports, Google Drive, publishing. Isolated import activation comes only after the real-CSV report is reviewed and you approve.
