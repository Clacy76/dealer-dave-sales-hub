# DealerSync direct delivery — November 12, 2026

## Decision and actual status

**Recommended: per-dealer signed HTTPS POST, automatically staged in private object storage, then validated and transactionally upserted. No Google Drive account or manually created folder.** This is not direct vendor database access: DealerSync never receives a database key or permission to write inventory itself.

**Working in preview:** folder-free direct-delivery preparation, provider-request/authorization drafts, downloadable technical instructions, reusable exact-rooftop full-snapshot validation and an unwired signed-byte/receipt preparation module. Direct delivery is the onboarding default. Owner correction: personal Drive is prohibited entirely; all Drive inventory UI, server functions, network reader and callback have been removed. This project's Drive connection was successfully unlinked and its secrets removed; the workspace connection/account remains available to other projects. Existing guided setup remains owner/verified-email bound and saves only unsigned acknowledgement evidence. Nothing is submitted to DealerSync automatically.

**Not implemented/active:** encrypted per-source credential provisioning, private quarantine bucket, durable receipt/queue adapter, leases/recovery, transactional receipt-to-import finalization, provider submission/e-sign, production direct ingestion. No source, credential, bucket, schedule, schema, vehicle or CRM row was created or changed by this work.

## Existing receiver audit

Read-only inspection found one paused QA webhook source belonging to a different dealer. **No HiLine feed source exists. Do not reuse the QA source.** Four private buckets exist for photos, print assets, staff photos and stips; no feed quarantine bucket exists. The live-feed code gate remains false.

The current route `/api/public/feeds/{sourceId}` checks its release lock before reading bytes or querying a source. Its enabled path verifies source-bound HMAC, bounds UTF-8 input, reserves a delivery ID, then immediately calls ingestion; it does **not** first store immutable raw CSV, provide durable retry receipts, or acquire a per-source import lease. Simply turning the gate on is unsafe.

`commit_feed_import` requires an active approved source and rechecks the approving user's inventory rights, then delegates to existing `commit_inventory_import`. Keep these VIN/stock, QR identity, manual-override and conflict rules. Existing activation RPC is not evidence of signed provider authorization/private staging/receipt prerequisites; an isolated additive contract is required before activation. No schema changes were made, so the existing `platform_require_admin` AAL2 guard remains unchanged. Capture its current guard in migration history before future schema work.

Platform owner **ASSIGNED** and active HiLine owner membership were verified read-only; no grants or MFA changes. Admin invitations/recovery controls were not retested.

## Simplest secure final architecture (not yet deployed)

1. **Owner self-service:** select rooftop, provider, exact provider DealerID, full-snapshot contract, expected row minimum, approved missing threshold, inventory/photo permissions; legally reviewed signed release plus provider reference. Prepared audit evidence never substitutes for authorization.
2. **Automatic provisioning:** authenticated owner request, server checks scope and approval, creates one immutable dealer-bound source and encrypted, revocable per-provider/per-dealer signing credential. No Drive folders. Automatically generate private storage prefixes; expose only status to the normal UI, and use an approved secure credential handoff. Never supply a platform login or database key to DealerSync.
3. **Signed intake:** rate/size/time limits; source must be approved for shadow receipt, not necessarily live inventory. Authenticate scoped credential, validate freshness, receive bounded raw UTF-8 bytes, verify HMAC. The new `prepareDirectReceipt` constructs proposed metadata and immutable dealer/source/delivery/hash path only; it does not store or acknowledge anything and is deliberately not wired to the public route.
4. **Durable quarantine:** private `feed-quarantine` bucket, immutable upload with overwrite disabled; actual bytes/hash/source/delivery/received timestamp in a protected receipt ledger. Source/delivery and source/content deduplication; same ID/different bytes rejected. Atomically reserve and finalize, recover abandoned reservations/orphans; source credentials cannot browse storage. Define/test retention and deletion of raw feeds. Do not promise exactly-once by placing an object alone.
5. **Receipt protocol:** proposed HTTP 202 only after durable bytes and receipt are finalized, meaning **received, not imported**. Matching retries return prior safe receipt/status, never a second import; different payload under the same ID is a conflict. A receipt/delivery conflict must not consume a failed delivery forever. Current route's 200/409 behavior is not this proposed protocol.
6. **Validated queue:** lease per source with fencing token, bounded retries and stale-delivery rejection. Require the exact DealerID on every row; required/unique headers, valid VIN/stock/YMM, zero duplicate/conflict/invalid rows, confirmed full-active completeness, generation time/row count and threshold protection. Check against the complete dealer inventory (paginated, never a truncated query). The reusable review protects against empty/incomplete snapshots and returns no inventory writes. Photo URLs are provenance only, never fetched or approved here.
7. **Transactional upsert:** only validated receipts and approved release enter an atomic receipt/lease/import-finalization RPC that delegates to existing inventory commit logic. Preserve vehicle IDs/public tokens, dealer assignments, overrides, leads and conversations. Missing records are review flags only, never deletion or automatic sold/archive; a later archive policy requires separately validated snapshots and explicit approval.
8. **Dealer/admin health:** durable received/held/validated/imported/rejected states, last success/late arrival, revoked credential, counters and safe errors; manual retry uses the same scoped queue and lease. Incoming daily pushes require no polling schedule; internal queue processing must be separately authenticated/provisioned.

Private storage and receipt-ledger creation require isolated staging approval. Any public-table migration must use explicit grants/RLS and the migration tool; do not apply proposals on the shared production backend. Storage buckets must use the storage API, not SQL.

## Exact instructions to send Alex Garcia now

> Alex — please keep HiLine's existing legacy FTP delivery unchanged. We want **parallel direct delivery into DealerIQ 2.0 over signed HTTPS**, not Google Drive, with DealerID **HiLineMotors** and filename **dealersync-dealeriq.csv**. Can DealerSync POST raw UTF-8 CSV and generate HMAC-SHA256 headers as specified below? Please supply a current authorized sample and confirm exact headers, full-active completeness/row count, export generation timestamp, daily timezone/window and photo URL rights. We have not yet validated the sample's columns.
>
> Destination pattern: `POST https://newlook.dealeriq.co/api/public/feeds/{provisioned-source-UUID}`. **This is not a usable HiLine URL yet**: no HiLine source UUID/credential exists, the receiver remains 503 locked, and the new private-staging path is not deployed. Do not start sending here. We will provide the complete source URL and credential securely after isolated acceptance and owner-approved deployment.
>
> Authentication: `X-DealerIQ-Timestamp` = Unix seconds within 300 seconds; `X-DealerIQ-Delivery` = unique 8–128 character letters/digits/underscore/hyphen ID; `X-DealerIQ-Signature` = hex HMAC-SHA256 over exact bytes of `timestamp + "." + raw CSV`, signed with the dedicated source secret. `Content-Type: text/csv; charset=utf-8`. Preserve BOM, CRLF and bytes; no multipart/compression/JSON wrapping. Current preparation limits: 15 MiB, 10-second intake deadline. Retries must keep delivery ID/body but refresh timestamp/signature. The final durable receipt and retry contract will follow after acceptance tests.
>
> Every row must contain exact `HiLineMotors`; no customer/credit/finance data or DMS write-back. No Google account/folder and no production database access are needed. We will agree parallel test delivery before any inventory updates; never switch off legacy FTP without Curtis's separate approval.

## If HTTPS POST is unsupported

**SFTP is a fallback, not available on app HTTPS hosting.** It needs a separately approved managed receiver: hostname/port, verified host-key fingerprint, one vendor/dealer SSH-key account restricted to its inbox without shell/cross-dealer access, immutable completed-file handoff (temp name → atomic rename), private encrypted storage, audited revocation and a scoped bridge into the same quarantine/queue. No host, inbox, key or paid service was provisioned. Do not use `newlook.dealeriq.co` as an SFTP host.

## Exact remaining actions

- Alex confirms signed HTTPS support (or SFTP-only requirement), real CSV, full-snapshot metadata and delivery window; dealer signs the reviewed release/provider requirements.
- Curtis approves isolated staging/provisioning; implement/test private storage, encrypted credential handoff/revocation, receipt ledger, concurrency fencing/recovery and safe atomic import finalization. Do not create a manual folder.
- Reconcile authorized real HiLine CSV against preserved legacy inventory in shadow mode, including VIN/stock/QR/photo correctness, missing threshold and duplicate/conflict cases. A successful provider send is not a receipt/import.
- Curtis explicitly approves deployment for authenticated **shadow receipts first**; only then share a complete issued endpoint/credential. Publishing this preview alone does not enable ingestion. Approve live upserts separately after acceptance; legacy remains intact until a further approved cutover.

**Actual deployment is needed:** production does not get this turn's code until an explicitly approved publish; release lock, missing infrastructure and unprovisioned source additionally prevent ingest. No publishing/domain/DNS/provider charge/vendor message occurred.

## Verification

### Owner correction follow-up — no personal Drive

- Disconnect tool succeeded; subsequent connection listing confirms **not linked to this project**, with the workspace connection preserved. No manual unlink is needed and no Drive file/content API was called during this correction.
- Removed Drive inventory UI, reader, server functions and scheduled callback. Moved pure validation into a provider-neutral snapshot module; direct delivery no longer imports any Drive module or credential.
- **73 tests passed in seven files**, including permanent no-Drive runtime checks; the first test run had a test-environment setup failure, corrected before the passing rerun.
- Authenticated desktop/mobile: Drive controls absent, direct instructions download and signed HTTPS onboarding verified, no Drive network calls, zero page errors, no mobile overflow. Empty receiver probe remains **503**. Screenshots inspected; latest compilation **build OK**.
- No inventory/CRM/FTP changes, role changes, private storage/source/credential provisioning, schema changes or publication. Owner ASSIGNED status was verified in the immediately preceding read-only audit, not re-granted or newly retested here.
- Next action: Alex confirms signed HTTPS support and supplies an authorized CSV; owner approves isolated staging/provisioning. Implement and test private durable storage, encrypted scoped credentials, receipts/leases and transactional import before approved deployment. No complete HiLine endpoint/credential is available today.

- **74 tests passed in six files**, including 14 direct-delivery tests and a folder-free onboarding test, plus existing HMAC/body bounds, exact HiLine identity, blank/duplicate/missing-threshold and egress protections. All use fixtures, not a real DealerSync export.
- Authenticated owner preview: direct delivery shown, draft instruction download verified, authorization link opens onboarding with signed HTTPS selected by default; desktop/mobile screenshots inspected, no horizontal overflow, zero page errors.
- Empty local POST to the existing receiver returned **503** before any CSV/source processing. No valid-source acceptance or production delivery was exercised.
- Latest automatic preview compilation: **build OK**. No unresolved build error observed; no publishing.
- Private persistence, concurrency, encrypted credentials, real CSV reconciliation and live upserts remain **unverified/unimplemented**, not passed by these tests.