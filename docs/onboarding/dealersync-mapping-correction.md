# DealerSync recording → 2.0 mapping correction

November 9, 2026. Staging code correction only; no real rows imported, receiver contacted, jobs activated, legacy changes or demo state changes.

## Recording evidence vs received file

Owner describes an 82-second legacy recording: Data Import → FTP/SFTP Import → Dealersync; SFTP/CSV Ready, 29 mappings, Skip duplicates, batch 1000, max errors 100, validation on, archive off, UTF-8/header CSV. These settings prove a visible legacy configuration **not successful file reception/import**. No SFTP host or credentials reproduced.

Mounted `Recording_2026-11-08_233321.mp4` is **34.30 seconds**, not the described 82-second recording; full legacy settings are therefore treated as owner-provided visible findings, not independently inspected frames. No sensitive connection frames extracted. Exact filename/DealerID receiver checks at 06:59 UTC remain: no matching 2.0 source, storage file or import; only paused QA feed history. Legacy receiver bytes/size/parse/VIN count/images remain **UNVERIFIED**. See `hiline-receipt-verification.md`; no new delivery claimed from a settings screen.

## Actual 2.0 equivalents

- Transport: `https_pull`, `webhook_push`, `manual_file` foundations; `sftp` is a schema option but **Blocked**, SQL activation rejects it. No FTP/SFTP listener/inbox or native SFTP fetch implementation. Live ingestion also hard-off independent of provider settings. No DealerSync-specific adapter; approved custom file format/mapping required.
- CSV file preview: Inventory → Import CSV, auto-map, validate and compare before confirming; **do not click Import on real/shared data**. UTF-8/BOM/header/quoted CSV supported; no legacy batch/Skip/max-errors/archive parity claimed. Atomic RPC matches VIN then stock, records conflicts, preserves overrides and identities; duplicate skip is not equivalent.
- Logs: `feed_runs` contains status/counts/hash/import/timestamps/error/diagnosis; `inventory_imports` contains batch metadata/counters/errors; `feed_webhook_deliveries` tracks delivery ID/timestamp. Normal ingestion parses bodies in memory; **no raw-feed archive bucket or SFTP filename persistence** is implemented. Closed webhook returns 503 before body/history.

## Exact target contract

Vehicle patch allowlist (21): `vin`, `stock_number`, `source_key`, `year`, `make`, `model`, `trim_level`, `body_style`, `exterior_color`, `interior_color`, `mileage`, `price`, `msrp`, `condition`, `status`, `engine`, `transmission`, `drivetrain`, `fuel_type`, `description`, `source_updated_at`.

CSV preview also accepts `external_vehicle_id`, `external_dealer_id`, `original_vehicle_url` for **separate pending destination verification**; these are not inventory patch fields. `dealer_id`, `series`, image/photo URL and options are **not** supported vehicle patch targets. DealerId must be checked against configured exact source `HiLineMotors` and approved isolated tenant externally; do not map it to a tenant UUID or assume it is the legacy QR dealer identity. DealerId→external_dealer_id requires confirmed identity equivalence, not an automatic guess.

| Visible legacy source | Correct 2.0 target / action |
|---|---|
| DealerId | Exact source-scope validation `HiLineMotors`; no generic `dealer_id` patch |
| VIN | `vin` |
| Year / Make / Model | `year` / `make` / `model` |
| Series | `trim_level` (not `series`) |
| New/Used | **`condition`**, never availability `status` |
| Stock # | `stock_number` |
| Autowriter Description | `description` (alias added) |
| Body | `body_style` |
| Separate availability source (not yet supplied) | `status` with provider-confirmed vocabulary |

## Status fix implemented and tested

**Unlike the legacy warning, 2.0 does support `status`.** Its live database CHECK permits `available`, `sold`, `pending`, `in_transit`, `hidden`; `condition` permits `new`, `used`, `cpo`. New/Used describes vehicle condition, not sold/pending/available. No semantic invention of availability.

- Auto-map correctly sends New/Used→condition and Series→trim_level. Added Autowriter Description alias.
- Explicit availability values normalize case/whitespace/underscore/hyphen: Active/In Stock→available, Sale Pending/Hold→pending, Sold→sold, In Transit→in_transit, Hidden→hidden. New/N→new, Used/U/Pre-Owned→used, CPO/Certified→cpo are condition values only.
- Wrong New/Used→status yields actionable validation error and rejects row, never silently ignores it. Saved feed mapping rejects unsupported targets (`series`, `dealer_id`), missing mapped source columns, and New/Used→status **before ingestion**. Generic CSV row validation uses the same condition/status rule; both paths tested.
- **No separate availability column = status absent in preview.** Existing RPC preserves omitted fields on existing rows but defaults **new rows to available** (condition used). Therefore a real shadow commit is **BLOCKED** until explicit availability source/value semantics or a separately approved conservative staging policy exists. This change does not certify direct RPC callers; SQL still strips invalid enum patches. No risky shared SQL applied.

Tests: concrete New/Used/Available, New/Sold, U/Sale_Pending pairs; wrong legacy mapping rejection, absent-status non-inference, visible header alias targets; saved target/header fail-closed checks; existing demo and release-gate tests retained. 40 targeted tests passed after correction.

## Safe shadow intake / minimum missing data

1. Receiver admin confirms exact file `dealersync-dealeriq.csv` arrival for `HiLineMotors`: timestamp/timezone, size/checksum, completed SFTP transfer/receiver receipt, parse/commit result. No secrets needed. A Ready screen/send notification is insufficient.
2. Obtain redacted **full 29-column header/mapping list** and approved sample rows/export, especially actual New/Used and availability values, price semantics, image column/format/rights, DealerId scope and VIN/stock uniqueness. No password/host in chat. If no availability field exists, flag that explicitly; do not infer sold from missing/new-used.
3. Authorize immutable read-only export copy to an **approved isolated** staging tenant/storage. No real dealer tenant/shared writes, no reroute, no original feed reconnect/replay. Validate exact DealerId per row before tenant assignment; mismatches/duplicates/partial snapshots block acceptance.
4. Parse local CSV through corrected preview, reconcile with original counts/VIN/stock/prices/condition/status/real photos, run offline `scripts/compare-shadow.ts` on normalized snapshots; photo mapping/content validation remains separate. Only after explicit import approval, isolated security gates and mapping semantics pass use atomic RPC; absence never implies sold/delete.
5. Leave SFTP legacy endpoint, schedule, credentials, file archive policy and live outbound unchanged. Stop only shadow work on mismatch; original continues. No production QR printing/capture or publishing.

Files: `src/lib/inventory/csv.ts`, `csv.test.ts`, `src/lib/feeds/parse.ts`, `feeds.test.ts`, CSV import preview (condition column), feed architecture note; this report. Sandbox demo and existing critical remediation preserved.