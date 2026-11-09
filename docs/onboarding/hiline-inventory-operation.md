# Hiline inventory operation — November 9, 2026

## Actual status
- **Working:** existing Hiline tenant contains 20 vehicles from the owner-uploaded `vehicles_export_2026-11-09.csv`. Browser review of that same authorized file showed 20 ready, zero validation errors, zero duplicates, zero new/price/status changes, zero missing saved vehicles. No new inventory commit was submitted during this task.
- **Working:** improved CSV review shows price and explicit availability changes, duplicate/split-identity conflicts, photo-column limitations, and exact `HiLineMotors` checks when a DealerID column exists. Truncated quoted CSV is rejected; the existing database import RPC still enforces tenant permissions, VIN-first/stock matching, manual overrides and conflict handling. No new database schema or policies applied.
- **Working:** on-screen real-vehicle QR, PNG download control, copy-link control and print window. Added selectable label width/height and optional saved price. Advanced colors, photo layouts, immutable templates/snapshots remain in the existing Sticker Studio; its production exports require verified destination mappings. Physical printer output was not tested.
- **Needs Configuration:** no Hiline `feed_sources` entry exists. The one source found belongs to a different dealership and is paused; it was left untouched. Credential presence is server-managed, never a readback of stored credential contents.
- **Blocked:** automatic pulls/push ingestion and manual remote sync remain release-locked. A managed scheduler already targets `/api/public/jobs/feed-sync` every 15 minutes, but the handler returns paused. It is not an active Hiline sync, nor does it establish 1:33 AM Pacific reception. No schedules were changed.
- **Blocked:** feed photo URL ingestion. The authorized CSV has no photo columns and Hiline has zero approved stored photos. Imported remote photo fetching needs a verified safe egress contract and exact vehicle association; no unrelated photos were substituted.
- **Blocked:** vehicle-specific Dave conversation/lead capture remains behind its existing release prerequisite. Public BMW QR opens the correct named vehicle, but currently lacks price, mileage, color, photos and connected Dave context. Do not represent it as a complete customer conversation.

## Missing legacy access, exactly
DealerSync's reported destination is the original DealerIQ receiver; reported dealer ID is `HiLineMotors`, filename `dealersync-dealeriq.csv`, daily around 01:33 Pacific. No receiver endpoint, read-only credential or actual receiver file bytes were accessible here. The project secret-name listing contained no legacy feed credential. No arbitrary legacy hosts were probed.

Needed from the authorized receiver operator:
1. A read-only HTTPS export URL pointing to that exact file, plus authentication type; or the actual FTP/SFTP server endpoint, port, exact file directory and scoped read-only account. SFTP requires an approved pickup service; this app has no live SFTP adapter.
2. Confirmation that this account may read only the Hiline export without changing the DealerIQ 1.0 sender/receiver arrangement.
3. A current exported CSV copy for immediate upload and receipt reconciliation. Uploading an older export does not prove daily-feed receipt.
4. Before automatic activation: verified DNS/connected-IP safe egress and isolated concurrent/idempotent import validation. Secrets alone cannot bypass these release gates.

No secrets were set, no live source created, no production/legacy data changed, no external messages sent, no publication or domain changes.

## Exact workspace links
- Inventory: https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/inventory
- CSV upload: https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/inventory/import
- Feed setup/logs: https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/integrations
- Sticker Studio: https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print
- Verified public BMW: https://newlook.dealeriq.co/v/918fda883e2e4e02?src=qr
- Preview host for the new changes: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app (same workspace paths)
- Local admin: https://newlook.dealeriq.co/super-admin/admins

New changes are preview-only; the published links do not imply this revision was deployed.

## Verification
- 57 tests in eight files passed: CSV, import review, feed parsing, fail-closed egress, vehicle QR, quick sticker, print model and label output.
- Authenticated Playwright: real uploaded CSV review, saved Hiline inventory QR, 50 × 80 mm print window, 390 × 844 mobile dialog without overflow; no page errors. QR bitmap independently decoded to the exact BMW public URL. Public page confirmed the named vehicle and showed honest missing-context messaging.
- Runtime screenshot evidence under `/tmp/browser/hiline/screenshots` (temporary, not a permanent deliverable).
- Latest automatic preview build reported `build OK` after the corrected optional-property type. No manual production build/typecheck was run; the harness owns those checks.
- Owner **ASSIGNED**: exact verified `mrlacystoyotas@gmail.com` identity has existing platform-owner designation. No owner, administrator, MFA or unrelated grants changed.
- Not tested: new commit, remote receiver download, schedule execution/import, photo URL ingestion, public Dave lead capture, physical printer output, grant/revoke flows (unchanged).