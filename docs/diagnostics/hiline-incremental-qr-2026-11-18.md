# Highline QR and incremental stickers — November 18, 2026

## Delivered and deployment
- Production database changes **0085 and 0086 applied**, verified by catalog/readback. Frontend is **preview only; not published**.
- Curtis's owner access remains **ASSIGNED and unchanged**. No roles, invitations, employee alerts, physical print jobs, visibility settings, vehicle identities or other dealer configurations changed.
- New available/public HiLine vehicles automatically receive missing verified native mappings from their **existing stored token**. Existing mappings are never replaced. Hidden/nonpublic vehicles never become public as a side effect.
- Existing 252 vehicles are the baseline, **zero marked new**. “New arrivals” means inventory first inserted after this rollout, not the dealer's actual acquisition date or stock age. New nonpublic arrivals stay excluded until explicitly made public by an authorized operator.
- “Needs stickers” includes eligible vehicles without explicit team-confirmed physical printing; generated PDFs remain in that queue. “Generated” and “Printed” filters, select-all-matching, original/refreshed reprints, and confirmation reversal are supported.
- Durable event aggregation reads all historical production sticker output, not the 100-row UI history page. TEST, QR-only, addendum and general-sign jobs do not clear the sticker queue. Older jobs remain **outcome unknown**, not retroactively declared printed.
- USB/device-driver and browser-print handoff remain distinct from confirmed paper output. No direct USB/Bluetooth integration was added.

## Live Highline audit
- Exact tenant: `18e41ad9-fe06-407b-9533-d02c7c1830b9`.
- **252 saved vehicles, 252 unique VINs/tokens; 244 available/public and verified mappings; eight nonpublic preserved.** No canonical VIN collisions found.
- Daily policy is enabled with add-new enabled. Last successful daily import **2026-11-18 08:51:15 UTC**: four inserted, 238 unchanged, zero updated/conflicts. November 17 inserted three; four durable held receipts exist.
- Generic feed source is still draft/photo-bridge transport and has no generic `last_success_at`; this does **not** mean the separate signed daily importer is inactive. No feed activation, Cloudways deployment, credential or schedule changes were made.
- Ten records have `missing_since`; existing native eligibility is available + public, while general Dave inventory independently excludes missing and stale records. This pass preserves those existing semantics.
- VIN-first/stock-second tenant upsert preserves record IDs, permanent tokens, manual overrides and links. Replay may create another import audit/refresh last-seen, but does not recreate vehicles. Daily latest-hash replay protection is not a complete A→B→A historical receipt ledger; unchanged identities remain protected. Strict historical write-free replay remains a limitation, not claimed implemented.
- Added exact UUID authorization to the owner replacement server path, one unambiguous DealerID requirement, and database canonical-VIN collision rejection. Noncanonical ambiguous inputs fail closed rather than merge real records.

## General store QR
No existing Highline sign or general-Dave settings existed. Created one **Showroom Dave** sign through the existing signed-in manager flow, approved internal dealer-wide destination, confirmed canonical public origin and enabled live mode. Service trade-up remains disabled. No old signage URL was replaced.

- Stable printable QR: https://newlook.dealeriq.co/g/8024f169ea109987e14907f0eb65a5a2
- Verified destination: https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2
- Opens **Hiline Motors · Showroom**, Start chat, no vehicle preselected or salesperson attribution.
- Actual downloaded QR PNG decoded to the exact `/g/` URL; actual sign PDF downloaded successfully. Separate signage jobs retain existing export-request semantics, not physical print confirmation; no sticker completion is inferred from signs.

## Vehicle PDF evidence
- Existing stock `044255`, VIN `W1KZF8EB9NB044255`, 2022 Mercedes-Benz E 350 4MATIC Sedan.
- Actual published Avery 94215 PDF generated in preview using real saved vehicle and protected print-job RPC, no physical printer command.
- Latest verification job: `971b8907-2d96-4ac8-a3b9-bfa2673dc05d`; generated event saved/read back, **zero physical confirmations**. Three one-car PDFs were generated during browser retries; these are export history only.
- Rendered PDF QR decoded to https://newlook.dealeriq.co/v/c5761bd641c54a8c
- Live page matched exact VIN, stock and Hiline identity. Price and sticker visually inspected. Existing physical layout/output renderer unchanged.

## Tests actually run
- **88 Vitest tests / 14 files passed**: print geometry, fit, stock/design resolution, native/general links, queue rules, import preparation and daily validation.
- Disposable PostgreSQL fixture (`tests/sql/hiline_incremental_qr_test.py`) passed real base-importer replay/new-row/token/creation preservation; pre-rollout baseline; no auto-public visibility; automatic native mapping/idempotence; hidden eligibility loss; durable request/generated/confirmed/reversed distinctions; event retry dedupe; cross-tenant/consultant/direct-write denial; canonical collision rejection.
- Isolated fixture uses explicit `/tmp/hiline-qr/socket:55446`, never managed credentials. Provision fixture roles/tables in an empty disposable database before rerun; script builds its own minimal schema.
- Signed-in browser: actual 244 matching/select-all and zero new-arrival baseline; actual published-design vehicle PDF/event readback; confirmation dialog with mutation intercepted (no real printed confirmation); live store/vehicle pages; 1280px desktop and 390px mobile in Modern and Sales Tower. No page errors observed.
- Latest automatic preview build **OK**, no unresolved build errors.

## Steps remaining / gaps
1. Curtis publishes reviewed frontend changes. Database automation and store QR are already active.
2. Highline Print portal → choose Avery 94215 → Needs stickers (initial baseline is intentionally unconfirmed), or New arrivals for subsequent eligible inserts → Select all matching → Print stickers/PDF.
3. Use the supported browser/USB driver, Actual size / 100%; confirm the batch printed **only after inspecting actual paper output**. Use All/reprint or history for replacement copies.
4. Next real scheduled feed/new-arrival mapping was not awaited or fabricated. Synthetic replay/new arrival passed, but physical Android/PWA scanning, paper alignment and actual USB output remain unverified.
5. No new paid AI calls, customer submissions, leads, employee notifications, record merges/deletes or publishing occurred. Legal links remain existing review drafts; this work does not certify legal/provider readiness.

## Links
- Preview print: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print
- Published print (new filters require frontend publication): https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print
- Signs: https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/signage