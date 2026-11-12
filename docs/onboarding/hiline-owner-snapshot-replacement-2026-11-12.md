# HiLine owner snapshot replacement — November 12, 2026

## Preview-only implementation

- Entry: HiLine Motors → Integrations → Shadow CSV check → Preview owner replacement.
- Final page: `src/routes/_authenticated/d.$dealershipId.inventory.import.tsx` with `provider=dealersync`, owner role required.
- Server: `src/lib/inventory/dealersync-import.functions.ts`; it rechecks owner authority, exact HiLine dealership name, exact filename, DealerID scope, unique valid rows, current comparison and the full-record backup checksum.
- Validation/backup helpers: `src/lib/inventory/dealersync-import.ts` and `src/lib/inventory/review.ts`.

## Required owner flow

1. Select the real local `dealersync-dealeriq.csv` again.
2. Review the actual 29 headers and selected mapping; no replacement header names are invented.
3. Require every row to be valid and unique, with zero identity conflicts and exact `HiLineMotors` DealerID where supplied.
4. Review expected counts. The owner-reported comparison should show 233 valid rows, 214 new, 2 price changes, 17 unchanged, 1 absent and 0 conflicts.
5. Download the required JSON backup containing every current HiLine vehicle record and source/backup SHA-256 checksums. The backup downloads locally and is not uploaded to storage.
6. Check the explicit owner approval and click **Confirm Replace — 233 vehicles**. The assistant did not perform this step.

## Write behavior and limits

- The existing `commit_inventory_import` RPC atomically upserts the validated full snapshot. VIN/stock matching preserves permanent vehicle IDs and public tokens; manual overrides and stored private photos remain intact.
- A second narrowly scoped owner update sets only absent HiLine vehicle IDs to `status=hidden` and records `missing_since`. It does not hard-delete or mark sold. Hidden vehicles remain available through Inventory's Hidden filter and Keep — still here action.
- The snapshot upsert and soft-hide are separate database operations, not one transaction. If soft-hide or its verification fails, the UI explicitly reports that the import committed but replacement completion could not be verified; it never reports full success.
- DealerSync confirmation skips destination creation/replacement. Leads, customers, conversations, deals, assignments, QR targets and photo rows are not written.
- Source photo URLs are neither fetched nor imported. Vehicles without stored photos show the existing **No photo yet** placeholder.
- Other dealers and all vAuto rooftops are excluded. Automatic sync remains locked; no Cloudways, cron, legacy feed, domain or publication change occurred.

## Verification performed

- 28/28 targeted tests passed at 2026-11-12 04:29 UTC (`dealersync-import`, `review`, `csv`, `shadow-csv`).
- Typecheck passed and latest automatic build reported `build OK`.
- Signed-in owner dry run used a synthetic 233-row CSV against the current HiLine workspace: required backup downloaded with all 20 existing vehicle records; Confirm remained disabled until backup plus explicit approval; zero POST/import requests occurred and no page errors were observed.
- Confirm Replace was not clicked. Real file headers/content and final server writes were not tested by the assistant.
- Read-only post-QA database check still showed 20 total / 20 active / 0 hidden HiLine vehicles, proving the dry run did not change inventory.
