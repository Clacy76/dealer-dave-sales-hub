# HiLine private photos: implemented vs blocked

Owner-reported real local evidence at 06:46 UTC: 233 matched vehicles; 12,556 HTTPS tokens; exact host images.dealersync.com; no rejected tokens. This establishes local syntax and identity matching, **not provider copyright/redistribution permission or a verified remote connection**. The assistant has not received the CSV or requested real image URLs.

## Implemented in preview
- Owner-local manifest from selected real headers, exact HiLineMotors DealerID and HiLine dealership UUID; VIN/stock conflict checks; source URL hash per vehicle and ordered deduplication. Reject other hosts and unsafe URL syntax. No photos fetched or database writes.
- Read-only authenticated server readiness verifies actual owner membership and saved photo count. A disabled Import photos control cannot start a job.
- Permission request letter on the existing local review screen.
- Isolated operator helper `scripts/dealersync-photos/prepare_photos.py`: resolves the exact fixed host; rejects all DNS answers if any is non-public; connects to a selected numeric public IP; checks actual peer IP; validates TLS certificate using the original fixed host/SNI; rejects **all** redirects. No hostname-only runtime fetch fallback. Bounded bytes, 20-second socket timeout, MIME plus image decoding, dimensions, JPEG re-encoding (metadata removal), deterministic files, atomic local file replacement, local checksum receipts and sequential rate limiting. Retries resume verified local receipts. Never uploads or changes inventory.

## Storage audit
Existing `vehicle-photos` bucket is private, 10 MiB/file. Authenticated membership permits reads; existing inventory-editor policy permits object inserts/deletes. Photo rows require same-dealer vehicle and inventory-editor authority; existing uploads default `approved=false`. Cover is lowest `position`. Existing per-vehicle uploads are available now.

Do not use that broad editor path as a provider-controlled ingestion API. No storage/schema/policy changes were applied to the shared backend. No approved/provider-host row was created. Existing schema has no durable per-vehicle source-URL receipt, lease or job table. A ready-to-run private importer is therefore **not** claimed.

## Minimum actions to obtain visible photos
1. In **HiLine → Integrations → DealerSync photos**, select `Photo Url List`, Pipe or Auto-detect; download the provider permission request and send it to Alex Garcia. Obtain written permission for copying/storing/displaying and actual permitted rate/bandwidth limits.
2. Prepare the private manifest locally only after owner attestation. Keep it private; this is not upload approval. No raw CSV/URLs are sent by preparation; only readiness and saved inventory identities are read.
3. Prefer DealerSync delivery of verified photo bytes + HiLine identity/order/checksum manifest to a separately provisioned private receiving path, avoiding all outbound URL retrieval. That receiver is **not deployed**. Alternatively approve the isolated helper on a separate secured machine, **not Cloudways**, after review and staging validation. It needs no app password, no arbitrary-host parameter and no access to legacy systems.
4. First validate three matched vehicles with one cover each in isolated staging. Then copy one cover per vehicle (233) after owner final approval; validate displayed private signed images. Only then approve the remaining 12,323 with explicit storage/egress budget. At a 10 MiB cap, 12,556 files could approach 123 GiB; actual size is unknown and capacity/cost are unverified.
5. Before all-car production automation: implement and isolate durable photo receipts with unique `(dealership, vehicle, source hash)`, owner-gated byte intake/commit, sanitized-byte checksum and provenance, verified permission reference, leases/retries/progress, and primary-photo append-only ordering. No vehicle fields/QR targets/people/deals may be written. Public approval only after actual rights verification; preserve all existing photos/cover ordering. Request separate release and real-job approval.

## Isolated helper usage (not executed on real sources)
Install supported Python 3 + maintained Pillow on an isolated secured machine. Use a private filesystem/user. Manifest contains source URLs; never upload it publicly or log it. Review provider permission/capacity first.

```text
python3 scripts/dealersync-photos/prepare_photos.py PRIVATE_MANIFEST.json PRIVATE_OUTPUT --provider-rights-and-owner-approved --limit 3
```

Default limit 3 items, not 3 vehicles; for three covers create a reviewed manifest with one first item per distinct matched vehicle. The helper only prepares local bytes/receipts. It does not make photos visible in DealerIQ. No CLI approval switch proves provider terms; it is an operator acknowledgement. Its real network integration, total wall-clock timeout, durable scheduling, production bandwidth and secure receiver remain unverified/incomplete.

## Fastest manual alternative
After provider permission, download authorized image files on the owner's computer and use each matched vehicle's existing **Upload photos** control. Uploading creates private photo rows, not vehicle changes. Do not manually mark public approval until copying/display rights are verified. No mass importer is active.

No publishing, real download, Cloudways/legacy/Drive access, photo/vehicle writes or role changes during this implementation.