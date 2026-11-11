# Nationwide onboarding increment — 2026-11-11

## Implemented in this Sales Hub preview
- Existing signed-in create-dealership flow now continues to `/d/{dealershipId}/onboarding`. Existing tenant creation RPC and staff invitations remain unchanged.
- Four-step owner-led rooftop/signer, provider/delivery, authorization and import/readiness wizard. DealerSync, vAuto, CDK, Reynolds and Other are selectable. Both provider-request and dealer-pasted authorized HTTPS URL paths exist, alongside local file review.
- Setup acknowledgement is saved under the requesting user's RLS into existing audit history, with account-email validation, document version and SHA-256 fingerprint. This is not an executed e-sign agreement, immutable cryptographic signature evidence or provider submission.
- Prefilled inventory authorization, provider request and existing dealer-agreement review copy download as PDFs. Signature/reference blanks remain unsigned. No invented commercial pricing.
- CSV/XML/JSON previews use existing parsers/validators. DealerSync preview checks exact DealerID when supplied. Preview does not fetch, save photos or commit inventory. CSV commit links to the existing atomic VIN/stock import flow; generic XML/JSON commits are not added.
- Dave setup guidance and the existing optional AI helper; no paid integration added and no real AI calls used in verification.
- Dealer feed status and corporate feed-health metadata. Corporate feed health requires existing platform MFA authorization; no secrets or source URLs appear in this overview.
- Sidebar/mobile menu and Integrations expose Dealer onboarding. Existing dealer QR and Dave behavior unchanged.

## Audit evidence and limits
Existing `feed_sources` supports draft, pending_approval, active, paused, error; credentials are in service-role-only `feed_source_secrets`. Storage is access-restricted but an independently validated tenant encryption envelope is not present. No new credential collection is added.

`commit_inventory_import`/`commit_feed_import` retain VIN-then-stock matching, dedupe/content idempotency, manual overrides and permanent QR identity. Explicit sold/status fields are handled by existing mapping. Missing records are never deleted or marked sold: clean complete snapshots flag for review. No new automatic missing threshold is imposed.

Existing ingest has retry backoff, run/error records and pause-after-failures logic. Durable claim/lease queue and concurrency protection are not established here. Existing source freshness metadata is not proof of a live nationwide adapter.

Hiline legacy feed stays unchanged. Exact reported DealerID `HiLineMotors`, file `dealersync-dealeriq.csv`, approximately 01:33 Pacific are provider reports, not verified receiver bytes. No fetch, reroute or real dealer inventory write performed.

## Blocked / not implemented
1. **True zero-touch signup/provisioning:** existing authenticated tenant creation remains; no anonymous signup, verified legal signer contract, tenant dedupe provisioning transaction or nationwide auto-provision queue added.
2. **E-sign:** reviewed legal terms, evidence validation and a connected signature provider/custom reviewed contract are needed. PDF and acknowledgement do not satisfy this.
3. **Provider submissions:** no verified DealerSync/vAuto/CDK/Reynolds submission API, destination or integration contract available. Prepared requests require human delivery/approval; no request is auto-sent.
4. **Reminders:** no delivery/enrollment contract or scheduled reminder queue installed; no external messages sent.
5. **Live ingestion:** LIVE_FEED_INGESTION_ENABLED remains false. Authorized URL syntax checks are not SSRF protection; direct fetch remains blocked behind default-empty host approval and missing DNS/connected-IP enforcing egress. SFTP requires a real external receiver. No arbitrary API access is claimed.
6. **Photos:** external URLs are not downloaded or marked approved. Exact inventory photo rights, protected egress/storage validation are required.
7. **Initial and recurring queue:** isolated schema/claim/retry validation, atomic receipts and encrypted credentials are required. No new managed schedules installed.
8. **Dave/QR activation gate:** readiness is advisory. No new server entitlements added or existing dealer permissions altered. Automatic new-dealer activation only after a valid import remains unimplemented, not claimed working.
9. **Provider approval tracking:** prepared acknowledgements/history and existing feed states are visible; authoritative third-party approval state and scheduled polling do not exist.

## Shared-backend boundary
No schema changes applied; current backend serves preview and production. Existing requirement to validate risky schema in isolated staging remains binding. The live `platform_require_admin` MFA guard was read and preserved, but migration-history capture and isolated queue/e-sign provisioning must precede future schema changes. Existing audit rows are not trustworthy as signature/activation authority.

## Publish steps
1. Review this limited onboarding increment and test a dealership owner preparing/downloading a packet.
2. Approve publishing the UI only if unsigned/manual/blocked states are acceptable. Nothing was published automatically.
3. Separately establish isolated staging, capture/preserve current MFA guard, then apply reviewed additive schema through the migration tool and validate RLS/cross-tenant/concurrency controls.
4. Obtain dealer/provider release forms, submission contracts and exact approved transport credentials. Confirm Volkswagen's approximately three-hour access window before access.
5. Provision verified protected egress or signed durable receiver, tenant-scoped encrypted credentials and claim/lease sync queue; validate Hiline shadow reconciliation without legacy reroute.
6. Verify initial/recurring imports, exact photos/prices/sold behavior, signed evidence, cancellation/revocation, reminders and server-enforced Dave/QR readiness before enabling automatic activation.

## Verification
- **79 tests passed** across onboarding, feeds and inventory (10 test files). New tests cover mandatory provider and authorized URL paths, ownership, verified-email binding, unsafe/credential URL rejection, existing provider storage mapping, valid-import readiness, exact HiLineMotors DealerID and generic JSON/XML previews. Existing egress, signature/body-size, Hiline shadow and inventory regression tests passed.
- Playwright restored the requesting owner's session and opened QA Synthetic Motors (test data) at `/d/077a4da7-9852-494c-963e-b9d923346e0d/onboarding`. Verified provider selection, authorized URL entry, local JSON review (1 valid row), desktop 1280×1800 and mobile 390×844; no horizontal page overflow or runtime errors. Screenshots visually inspected.
- Saved exactly one conspicuous `[TEST]` setup acknowledgement in QA tenant, downloaded its authorization PDF and confirmed history survives reload. No real dealer changes, customer leads, messages, network feed fetches or inventory commits.
- Rendered the downloaded PDF using pdftoppm and visually inspected it; readable single-page review copy with signature/reference blanks, unsigned status, timestamp, ID and hash. No legally executed signature claimed. Dealer agreement/provider request PDF buttons exist but their PDFs were not separately downloaded in this run.
- Corporate Feed health correctly refused the session without two-step verification. An MFA-authorized positive health read was **not** exercised.
- Latest harness build after code changes: **build OK, 2026-11-11 20:48:20 UTC**. No current unresolved build errors observed. No manual build/typecheck run.
- No signup account creation, live provider, real feed sync, new photo ingestion, QR printing or live Dave activation test performed in this increment. Existing suites, rather than real dealer mutation, provide regression evidence.
- Verified existing platform owner row is present (**ASSIGNED**); owner/admin grants and MFA unchanged. No new dealer ownership or role grants invented.

## Exact changed paths
- Added `src/lib/onboarding/workflow.ts`, `workflow.test.ts`, `setup.functions.ts`, `pdf.ts`, `AGENTS.md`.
- Added `src/routes/_authenticated/d.$dealershipId.onboarding.tsx` and `src/components/feeds/FeedHealth.tsx`.
- Updated `src/components/WorkspaceShell.tsx`, `src/components/admin/CorporateConsole.tsx`, `src/routes/_authenticated/app.tsx`, `src/routes/_authenticated/d.$dealershipId.integrations.tsx`, root `AGENTS.md`, `roadmap.md`, and this report.

## Access / deployment
- Preview QA URL: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/077a4da7-9852-494c-963e-b9d923346e0d/onboarding (authorized QA owner/staff only).
- Real dealer access: sign in → dealership sidebar **Dealer onboarding**, or **Integrations → Guided onboarding**. Creation from **Switch workspace → Set up a dealership** continues to this wizard.
- Corporate metadata: **Super Admin → Feed health**, verified platform administrator plus two-step verification required.
- Production remains https://newlook.dealeriq.co; this increment is not published. Publishing the UI does not configure/unlock automatic activation.