# DealerSync current-feed repair — November 15, 2026

## Working in preview
- Exact `Photo Url List` is automatically resolved when a DealerSync mapping has no selected image column. An explicit selected column is preserved and a missing selected column fails validation. Owner mapping selection prefers the exact header; server-side saves resolve the same header. Photo provenance stays separate from inventory fields and approved stored photos.
- Pipe-delimited lists retain original order through 87 and 100 URLs per vehicle; 101 rejects the entire cell rather than silently truncating.
- Removed the obsolete 12,556-item job/helper ceilings and the hardcoded `APPROVE 233 COVERS` confirmation. Cover confirmation is now `APPROVE CURRENT FEED COVERS`; three-cover approval is unchanged. Capacity aligns with 5,000 vehicles and 100 photos each; actual phase counts come from the manifest.
- The unapplied SQL proposal uses the same capacity and confirmation. It was NOT applied or executed this turn.
- Changing photo mapping or photo authorization clears the old local validation result.

## Source diagnostic vs independently verified evidence
Curtis's November 15 diagnostic supersedes historical source totals: 1,585,952 bytes; 237 unique VIN/stock rows; 29 columns; exact DealerId `HiLineMotors`; exact `Photo Url List`; 12,735 pipe-delimited HTTPS URLs, 36–87 per vehicle, all `images.dealersync.com`. Written download/store/display permission and no provider rate restrictions are confirmed from November 13.

The actual November 15 CSV is absent from both mounted upload directories. ChatGPT's attachment is not accessible in this Lovable environment. No current VINs, stock values, image paths or complete 29-header list were read. No source image was downloaded; no file or gallery evidence is fabricated.

Read-only current database results at approximately 17:03 UTC:
- 233 `available` HiLine vehicles and 1 `hidden` vehicle; all have `public_visible=false`.
- Zero photo rows, approved photo rows and HiLine private photo objects.
- Zero HiLine feed sources.
- Photo-transfer jobs and feed-delivery staging tables are not deployed.

237 minus 233 is a four-row net difference, NOT evidence that exactly four particular vehicles are new. Actual VIN/stock comparison must enumerate additions, missing vehicles and conflicts before any import. Existing identifiers, QR targets, history, manual overrides and legacy delivery stay untouched.

## Tests actually run
- 95 affected TypeScript tests passed across eight files.
- 10 Python sanitizer/uploader tests passed.
- New synthetic fixtures verify 237 rows, 12,735 ordered photo references, the 36–87 range, and acceptance of 237 covers/full galleries beyond the old ceiling. In that explicitly synthetic same-identity fixture, 233 existing plus four new reconcile without mutation; this is not a real-feed reconciliation.
- Existing mocked private-upload/commit, idempotency, failure, retry and locked-endpoint tests passed. These are not real Cloud storage integration tests.
- Latest preview compilation log: `build OK` at 17:03:28 UTC. No SQL execution, phone/gallery browser test or real-image canary ran this turn.

## Exact remaining blockers and secure route
1. Provide access to the existing completed Cloudways file via securely provisioned, narrowly scoped read access (verified account scope/host key), or an approved private ingestion route. No credentials in chat and no public CSV URL. Attaching the same CSV directly in Lovable is an optional immediate diagnostic alternative, not a replacement for scheduled delivery.
2. Validate/provision the existing private staging and photo-intake proposals in isolation, including signed bytes, real private storage and displayed galleries. The current shared backend has neither contract and the endpoints remain locked; permission alone does not deploy them.
3. Read exact source bytes/headers and compare all 237 identities to current HiLine inventory, then stage one cover on each of three matched vehicles. Verify stored object counts/checksums, photo associations and galleries before proceeding to covers and remaining galleries.
4. Complete durable incremental reconciliation/refresh and approve retention behavior; configure the existing read-only Cloudways bridge outside the webroot only after validated deployment/activation approval. No schedule was installed or changed.

Owner: ASSIGNED (existing authorization preserved; no grant changed). Full import: BLOCKED. Automatic photo sync: BLOCKED. Production deployment: unchanged; nothing published. Legacy: untouched.

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app

Current published application (not updated): https://newlook.dealeriq.co