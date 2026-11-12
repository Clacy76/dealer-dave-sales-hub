# HiLine Motors · DealerSync Google Drive integration
Version 2026-11-12.v1 · Preview only · Not production-active

## Working in this increment
- Existing dealer Integrations page includes Google Drive daily-inventory setup. Owner can save provider, folder ID, exact filename, DealerID, minimum rows, maximum missing percentage, full-active acknowledgement and photo-review permission.
- Setup and review outcomes append requesting-user, dealer-scoped audit evidence; evidence is not an electronic signature, provider approval or trusted scheduled-source configuration. Owner/sales manager/inventory staff endpoints recheck dealership roles. UI currently exposes the panel to managers only.
- Upload sample and review against existing CSV inventory under user permissions, without inventory writes. CSV suggestions use current parser aliases. Explicit column names survive reordering and missing mappings fail closed.
- Server-only OAuth connector reader uses fixed Google Drive gateway endpoints, Shared Drive flags, exact parent/filename, duplicate-file rejection, bounded UTF-8 bytes and file version/size/modification/checksum equality before and after download. No private keys or access tokens are returned.
- Clean full-active snapshots require exact DealerID, year/make/model, valid VIN or stock, no duplicates or identity conflicts, consistent row widths, a file no older than 36 hours, configured minimum count, and missing ratio at or below configured threshold (default 20%, maximum 25%). No sample columns have been validated against DealerSync's email attachment.
- Photo URL mapping is row-bound provenance only, never fetched, displayed, imported or approved. Query-bearing URLs are held rather than leaking signed credentials. Comma-separated image lists are not supported until the actual sample delimiter is verified.
- Manual “Check Drive now” does read-only review; it is disabled when no connection exists. Uploaded sample never claims Drive receipt.
- Protected `/api/public/jobs/drive-feed-sync` callback exists and returns a blocked response to authenticated scheduler calls. No schedule has been installed.

## Not implemented / blocked
This is a safe preparatory increment, NOT production-grade unattended ingestion. No live Drive read was possible (no accessible Google Drive connection), no actual sample was supplied, no automatic commit, no archive, no automatic image import, no durable source/lease/receipt schema, and no daily job is active. Existing ingestion and feed release locks remain unchanged.

The shared database permits only manual_file/https_pull/webhook_push/sftp transport. It has no approved Drive transport/source configuration. Audit evidence must not be promoted into runtime permissions. No migration was applied; owner MFA admin guard untouched. Need isolated staging validation before source/RLS/claim/quarantine/receipt changes.

## Required handoff from Curtis / Alex
1. Connect a dedicated inventory-only Google account using https://lovable.dev/connectors/google_drive/connect?workspace=e62d6a48115008351407 ; give project owner Can use access if the connection belongs to another workspace member. Prefer least-privilege Drive read access. Do not share passwords in chat.
2. Share the actual folder with that connected account as Viewer (or equivalent read-only Shared Drive permission). Supply folder URL/ID and confirm exact filename `dealersync-dealeriq.csv`; direct file ID is helpful. Confirm whether updates replace content on one stable ID or create new daily files. A dedicated folder with exactly one matching authoritative CSV is required.
3. Attach a current full CSV from the DealerSync email, with authorized inventory only. Verify DealerID `HiLineMotors`, exact headers, delimiter, encoding, image delimiter/rights and active-only semantics. “Same as legacy” is not a validated mapping.
4. Provide signed read-only release/permission reference and confirm delivery timezone/window. Previously reported 01:33 Pacific is not newly confirmed for Drive.
5. After isolated lease/receipt validation, approve shadow daily reads. Reconcile consecutive complete snapshots against legacy before owner-approved activation. Legacy FTP stays untouched.

The app connector accesses the connected operator account, not each future dealer's account. Future dealers can share dedicated folders with that controlled inventory account. Independent per-dealer OAuth/service accounts require an explicitly approved credential-binding and revocation design; not implemented or implied here.

## Production activation design still required
Use a durable per-source configuration tied to exact dealer and credential binding; owner-only approval verified server-side, revocation, atomic lease with expiry for manual/scheduled races, private quarantine receipt with hash and Drive version, idempotent source/hash commit through commit_feed_import → commit_inventory_import. Successful CSV parse alone is not a successful committed import. Read back committed import status/errors/conflicts before last-success or missing review. Preserve vehicle id/public_token/manual overrides and lead/conversation associations.

Schedule one consolidated daily authenticated callback after the verified delivery window using the managed schedule tool; at most twice/hour callbacks may be spread about 30 seconds after the scheduled minute. No custom HTTP cron SQL or secrets in job bodies. Large files/processing need a reviewed queue rather than assuming completion inside a short HTTP callback.

Archive is deliberately not enabled: existing rule permits missing_since review only, not automatic sold/delete. If owner approves reversible archive later, require clean complete committed snapshots, source-owned vehicles only, exact existing-vehicle reconciliation, consecutive successful observations, grace period and threshold checks inside the database transaction. Thresholds must use existing matched vehicles, not new additions to dilute missing percentage. Exclude manual/other-feed vehicles. Do not reinterpret absence as sold.

## Access
HiLine preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/integrations
Dealer setup: `/d/{dealershipId}/onboarding` and `/d/{dealershipId}/integrations`.

## Deployment
No publication, legacy FTP action, live inventory overwrite, schedule creation, credential creation or provider charge was initiated. Owner authorization ASSIGNED/PENDING was not independently re-audited in this feed task; legitimate access preserved, no grants changed.

## Actual verification
- 58 tests passed across Drive snapshots (16), mocked Drive download/version/byte checks (5), feed parsing/security (9), shadow comparison (6), bounded push body (14), onboarding (8). Latest automatic build passed after fixes; no unresolved build errors observed.
- Signed-in HiLine Integrations rendered on desktop and 390px phone; Drive action disabled with no account. Uploaded fictional wrong-dealer CSV was rejected through the real server review path; audit review evidence saved, no vehicle/lead/conversation writes. No page errors or horizontal phone overflow.
- Screenshots inspected: desktop setup and phone held-review state. Live Drive download, provider columns, successful same-dealer delivery, scheduled sync, archive and real image import remain unverified/unavailable.