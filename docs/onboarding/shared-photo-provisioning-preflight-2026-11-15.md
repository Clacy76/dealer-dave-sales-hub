# Shared HiLine photo intake preflight — November 15, 17:55 UTC authorization

## Verified live, read-only
- HiLine: 234 saved vehicles, 233 available; zero vehicle-photo rows.
- Source `b263d5d7-9659-488f-939d-7d558c1d2297`: draft, CSV, webhook push, snapshot. Its source provider is `custom`; saved owner review explicitly identifies DealerSync / HiLineMotors.
- Saved inactive review: 29 exact headers, `Photo Url List`, VIN=`VIN`, stock=`Stock #`, rights confirmed. No activation attribution.
- Missing: `feed_delivery_receipts`, `photo_transfer_authorizations`, `photo_transfer_jobs`, `photo_transfer_items`, `photo_transfer_events`.
- Existing `vehicle-photos` bucket: private, 10 MiB file limit. `feed-quarantine` absent.
- Vehicle-photo storage reads use dealership membership; writes/deletes use verified inventory-editor authority. New staging must not widen these existing policies.
- Existing owner helper checks active dealership memberships, not profiles or browser roles.
- Secrets listing contains no Cloudways access credential or `DEALERSYNC_PHOTO_HELPER_SECRET`; available connectors do not include Cloudways/SFTP. No attempt to log in, expose the CSV publicly, or use Drive.

## Migration review findings before execution
Existing proposals `04-dealersync-staged-feed.sql` and `05-hiline-photo-intake.sql` have explicit grants/RLS and service-only mutation functions, but are not ready to apply verbatim for this new request:
- Plain CREATE TABLE / CREATE POLICY / CREATE FUNCTION statements are not reapplication-idempotent.
- Photo authorization and job creation are hard-scoped to HiLine; provider-neutral storage contracts and separate per-rooftop authorization need an additive design before Volkswagen/vAuto use.
- Several SQL lease/receipt checks use nullable comparisons; null/missing values must explicitly reject, not fall through PL/pgSQL IF.
- Canary requires three items but SQL must independently enforce three distinct matched vehicles, not rely only on the server schema.
- Existing feed reservation requires an active inventory source; photo-only canary intake must not require activating the inventory importer or modifying saved inactive mapping.
- Full-gallery budget currently reserves worst-case 10 MiB per source, not measured total; approval must reflect real byte requirements, not invent a cost allowance.
- A local manifest's vehicle UUID is not independent server VIN/stock proof. Real source bytes must be validated against the saved mapping and live dealer-scoped vehicle identities before jobs are authorized.
- Existing sanitized-byte handler and pinned-TLS Python helper are implemented but code-locked; no general server photo fetch may bypass protected egress/sanitization.
- Eight absent vehicles are owner-reported; no current CSV is available to reconcile them. No vehicle deletion/hide/sold update authorized by preparation.

## Required recovery checkpoint
Cloud provides daily database snapshots, but this session has no tool to read backup inventory or prove restore availability. The newest snapshot timestamp must be confirmed from **More → Database → Manage → Backups** before applying the owner's backed-up shared migration requirement. Database snapshots do not include storage files. Current photo rows are zero; do not infer all unrelated storage is backed up.

Prefer failure recovery without destructive rollback: keep new receipts/jobs paused, revoke execution on new write functions only, disable new receiver routes, leave source inactive, retain rows/objects for reconciliation. Do not drop tables, delete photos, replace existing owner-save/identity RPCs, or restore the whole database automatically. A full daily-snapshot restore loses later writes, reverts schema and causes downtime; owner must explicitly confirm it.

## Exact next actions
1. Owner supplies only the newest UTC backup timestamp shown in Backups (not credentials). No restorable-backup verification or migration application claimed yet.
2. Prepare/review additive idempotent contracts addressing the above findings; run new concrete safety tests before using the migration tool. Provision private quarantine and verify grants/policies live.
3. Cloudways administrator provisions restricted secure access for the existing account, supplies verified host-key fingerprint and exact application path, or runs the existing separate local bridge outside `public_html`. Credentials remain in secure settings; no browser password form, chat password or invented hostname.
4. Obtain exact source bytes; reconcile VIN/stock/DealerId, including the eight reportedly absent vehicles. Then three real covers, private storage readback and authorized gallery evidence; no real-photo claim before all three.
5. Review measured canary, full-cover reconciliation and byte/storage budget before full galleries/daily scheduling. VW/vAuto remain separate authorized rooftops; no API integration is presumed.

## Outcome this turn
Scoped shared-backend authorization recorded and live schema/mapping/bucket/policies inspected. No migration, bucket change, source read, photo import, activation, schedule, publication, Cloudways or legacy mutation. Backup timestamp and secure source access are the immediate blockers. Existing visual work is not a dependency.