# DealerSync → Hiline Motors: receiving instructions and readiness

Checked November 10, 2026. **Not ready for new vendor delivery. No live receiver or credential was provisioned; nothing published.**

## Ready-to-send message to DealerSync

> Please keep existing DealerIQ 1.0 delivery unchanged for dealer ID **HiLineMotors**, filename **dealersync-dealeriq.csv**, daily around **01:33 America/Los_Angeles** (09:33 UTC during standard time; 08:33 UTC during daylight time).
>
> DealerIQ 2.0 does not currently have a verified FTP/SFTP receiving hostname or dedicated transfer login. **Do not use newlook.dealeriq.co as an FTP/SFTP host.** We will supply the actual hostname, port, host-key fingerprint, inbox and dedicated credentials only after a separate receiving service is provisioned and tested.
>
> Can DealerSync deliver the same CSV through an authenticated **HTTPS POST with HMAC-SHA256 headers**? Our existing HTTPS push path is `/api/public/feeds/{source UUID}` on `https://newlook.dealeriq.co`. This is an alternative under preparation, **not an active Hiline destination**: a Hiline-specific source UUID and shared credential are not configured, and the endpoint currently returns HTTP 503. Please do not start new delivery yet.
>
> Proposed dual delivery is **30 days after the first successful, validated DealerIQ 2.0 feed**, not from account creation or the first send attempt. We will acknowledge the validated receipt and agree the start/end dates. Continue both destinations until we explicitly approve a legacy cutover; please do not automatically stop legacy delivery at day 30.
>
> Please confirm HTTPS/HMAC support, retry/unique-delivery-ID behavior, complete-snapshot versus incremental semantics, exact CSV headers/encoding, availability/sold values, and photo URL columns/rights. If SFTP is required, we must provision a separate receiver first. Credentials will be exchanged securely, never in ordinary email or chat.

## Exact available routes, not interchangeable identifiers

- Existing published HTTPS route pattern: `POST https://newlook.dealeriq.co/api/public/feeds/{source UUID}`. `{source UUID}` must be the actual `feed_sources.id` assigned to a vendor/dealer source, **not** a dealership UUID, filename, or `HiLineMotors` string. No Hiline source exists, so there is no complete authorized Hiline machine-upload URL to provide today.
- Immediate authenticated owner/staff CSV review/upload page: `https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/inventory/import`. This is an interactive page for authorized people, **not** an endpoint or login for DealerSync automation.
- Preview of unpublished receiver hardening: `https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app`. No vendor should be pointed here before approved staged acceptance testing.
- Hiline Integrations page: `https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/integrations`.
- Corporate Administrator Access: `https://newlook.dealeriq.co/super-admin/admins`; login: `https://newlook.dealeriq.co/auth`.

## Hosting and configuration evidence

The app hosting handles HTTPS requests; no deployable SSH/FTP daemon or managed file-transfer inbox is available in this project. `sftp` appears only as a feed schema choice; activation explicitly rejects it. Available workspace connections do not supply a receiving service. Secret-name inspection found no legacy transfer credential or vendor receiving credential; no values were read. This establishes **no receiver available/configured here**, not that no unrelated external server exists anywhere.

Read-only database inspection: Hiline Motors exists with timezone America/Chicago; no Hiline `feed_sources` row. The only saved source is a paused QA webhook for another dealership, which must not be reused. Storage has private vehicle-photo, print, staff-photo and stipulation buckets, **no feed quarantine bucket**. No source, bucket, credential, schedule or inventory row was created/changed.

Existing `feed_source_secrets` is service-role-only and inaccessible to ordinary browser reads, but stores text credential fields. That is **not evidence of application-level ciphertext or a verified secret vault**. Existing one-time webhook-secret generation does not establish encrypted receiver setup; do not issue vendor credentials through that path until approved encrypted storage/rotation is in place.

## HTTPS wire contract already supported by the disabled route

After isolation, provisioning, acceptance and explicit deployment/release approval:

1. HTTPS POST, `Content-Type: text/csv; charset=utf-8`; raw UTF-8 CSV body, not multipart, JSON wrapping, gzip or a file URL. Preserve bytes/line endings/BOM between signing and sending. Maximum **15 MiB (15,728,640 bytes)**; intake deadline **10 seconds** in new preview hardening. HTTP transport uses standard HTTPS; this says nothing about an SFTP port.
2. `X-DealerIQ-Timestamp`: Unix epoch **seconds** at send time, within 300 seconds of the receiver.
3. `X-DealerIQ-Delivery`: unique 8–128 character identifier, only ASCII letters/digits/underscore/hyphen.
4. `X-DealerIQ-Signature`: hexadecimal HMAC-SHA256 using the dedicated shared source secret over the exact UTF-8 bytes of `timestamp + "." + raw CSV body` (optional `sha256=` prefix accepted). Secret never belongs in a URL, CSV, browser bundle or log.
5. Destination's source record fixes the dealer; caller cannot choose a different dealer in a body/header. Add exact `HiLineMotors` validation for any DealerID column to the automated path before activation; the existing manual Hiline review already provides it. Wrong/blank/mixed IDs must quarantine/reject the entire delivery.
6. Existing enabled-path responses: 200 with `{ok:true,rows,errors}` only after import RPC returns; 401 invalid signature, 404 unknown/inactive source, 409 duplicate delivery ID, 422 parse/import failure, 429 existing delivery-rate guard, 503 release lock. New hardening adds 400 invalid UTF-8/empty/compressed upload, 408 intake timeout and 413 oversized input. **These are implementation details, not proof of live acceptance.**

The current delivery reservation happens before import and a repeated delivery ID returns 409; it does not return a durable prior receipt. A failure can consume its delivery ID. Therefore final retry protocol and durable atomic acceptance must be implemented/tested before handing off credentials; a 409 or provider send notification is not validated receipt.

## Required HTTPS provisioning and acceptance gates

- Confirm an **isolated staging backend**; current preview/published app share a backend, so no staging writes or risky schema changes were made here.
- Create one dedicated DealerSync/Hiline source with immutable dealer binding, mapped CSV schema, snapshot semantics and named owner approval. Do not reuse another dealer's source or a platform admin login.
- Provision a unique per-vendor/per-dealer HMAC credential, encrypted in server secret storage or an application-encrypted vault with a separate encryption key. Only the receiving service can decrypt; UI exposes presence/rotation status, not stored values. Exchange the shared value securely with DealerSync, support revocation/rotation/audit and keep old credentials disabled after rollover. No secret is fabricated in this document.
- Create private immutable feed quarantine/staging storage, dealer/source/delivery scoped paths, retention policy, receiver timestamps, byte count, SHA-256 and receipt ledger. Never acknowledge successful receipt until the complete file and metadata are durably saved. Quarantine is separate from inventory/CRM.
- Validate UTF-8/header CSV, exact dealer identity, VIN/stock consistency, duplicates, mapping, required columns, price/sold values, empty/truncated files and snapshot completeness. Preserve existing manual overrides, vehicle/QR identities and conflict-not-apply behavior; missing rows never automatically mean sold/deleted. Photo URLs remain unfetched/unapproved until a safe authorized photo path is implemented.
- Implement atomic replay/idempotency/receipt behavior and concurrent-delivery tests. Import only validated approved deliveries through the existing commit RPC; no automatic CRM/customer writes. Live release gate remains false until prerequisites pass.
- Test authenticated acceptance, revoked/wrong credentials, wrong dealer, oversized/chunked/slow/empty/malformed files, retries, simultaneous delivery and reconciliation against authorized real exports. Confirm durable receiver receipt separately from inventory import.
- Publish only after Curtis approves; then share the actual source URL and securely issued credential. Push delivery needs no arbitrary outbound legacy fetch; legacy pickup still requires its own authorized endpoint and vetted egress path.

## If DealerSync supports only SFTP

Provision an approved external managed SFTP receiving service or hardened SSH receiver, **outside this app's HTTPS hosting**, without starting purchases automatically. Required deliverables:

- Actual DNS hostname, confirmed listening port and verified SSH host-key fingerprint.
- Dedicated DealerSync identity restricted to Hiline's inbox (and a separate identity for each vendor/dealer); no interactive shell, no cross-dealer browsing and no platform/customer access. Prefer SSH public-key authentication; if passwords are required, vendor-specific strong secrets with secure exchange/rotation.
- Encrypted storage and server-side credential/key management, audit logs, access revocation, retention, size limits, partial-file/temp-name handling and atomic completion/rename acknowledgment.
- A restricted bridge that forwards completed files into the staged HTTPS validation pipeline, using its own scoped credential; no direct production database key and no legacy receiver changes.
- A redacted successful test receipt showing timestamp, filename, DealerID, bytes/hash, durable acceptance and validation result before agreeing dual-delivery start.

Hostname, SFTP port, username, inbox and host-key fingerprint are currently **not supplied or verified**. No external infrastructure was provisioned or charged.

## Actual implementation and checks this turn

- Hardened the existing disabled push path, rather than creating a second misleading receiver: source/header checks before bounded streaming; 15 MiB actual-byte ceiling even with false/missing Content-Length; 10-second timeout/cancellation; strict UTF-8 and BOM-preserving signature input; empty/compressed rejection; removed unsafe non-null assertion.
- **40 tests passed across four files**, including 14 new push tests, existing HMAC/parse tests, outbound SSRF default-deny tests and Hiline dealer/diff tests. Tests use local fixtures only, not live vendor deliveries. Initial node-environment test setup failed and was corrected; rerun passed.
- Published route was probed once with an **empty** POST using a non-source dealership UUID: HTTP **503**, release-lock JSON. Preview/local route also HTTP **503**. Since release denial occurs first, neither request read/stored CSV, queried a source or imported inventory; this does not prove a valid-source upload.
- Latest automatic preview compilation: **build OK**; no manual production build/typecheck performed (environment workflow). No unresolved error in that signal.
- Curtis's exact verified account retains platform-owner designation (**ASSIGNED**) and `platform_require_admin()` still contains its **AAL2** requirement, both checked read-only. No grants, invites or recovery settings changed/tested here.
- Missing controls: provisioned SFTP/HTTPS credentials, encrypted receiver secret handling, private quarantine, durable retry receipts, automatic DealerID guard and isolated concurrency acceptance. Receiver remains **Blocked / Needs Configuration**, not connected.
- **No publishing, DNS/cutover, vendor messages, purchases, legacy changes, schedule activation, inventory writes or customer writes.**