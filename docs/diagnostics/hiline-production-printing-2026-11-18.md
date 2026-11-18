# HiLine production printing — authorized November 18, 2026

## Result
Working in preview against real production configuration: one actual production PDF generated and persisted. Frontend publication remains with Curtis. Physical printer output/alignment unverified; no printer job sent.

- Exact tenant: `18e41ad9-fe06-407b-9533-d02c7c1830b9`, Hiline Motors, not deleted.
- Before: 252 saved vehicles, 244 available/public, seven available/nonpublic, one hidden/nonpublic; zero print connections/destinations.
- Independently requested all 244 native URLs on `https://newlook.dealeriq.co/v/{existing public_token}`: every request returned HTTP 200, no redirect, and exact saved VIN, stock number and Hiline Motors customer-screen identity. No invented tokens, identities or host.
- After: one native trusted connection, 244 verified destinations; database readback confirms 244 exact active token/vehicle matches and zero invalid mappings.
- All mappings created through signed-in manager `set_vehicle_destination`, `_replace=false`; connection through existing RLS-protected insert. Manager and active-dealership RPCs passed before writes. Re-running configuration returned 244 already verified, no replacements.
- No inventory/customer/employee/role/feed changes; no other dealer configuration changes. Public route checks recorded normal QR scan telemetry. Existing platform owner ASSIGNED, unchanged; production MFA guard preserved.

## Narrow contract repair
Applied `0080_hiline_native_print_destinations.sql` through supported migration tool to the production database (not frontend publishing). Installed function/trigger readback confirmed. Existing contract required both dealer/vehicle path placeholders; native `/v/{token}` has only token. The public resolver would also have redirected to itself after mapping.

- Native exception is restricted to this exact authorized tenant, canonical host, `/v/{vehicle_id}` and tenant UUID as configured dealer identity.
- Mapping safety re-reads actual active/public vehicle token and nondeleted dealership. New destination trigger binds mapping vehicle ID to that exact token and host, preventing one car being mapped to another car's token.
- Existing external-link contracts, manager authorization, published templates and print snapshot guards remain enforced.
- Resolver serves its existing customer vehicle screen for native mappings rather than self-redirecting; external resolution unchanged.
- Frontend recognizes that narrow path, lists exact unverified selections and offers **Keep only verified selections**. No automatic inclusion/exclusion without user action.

## Actual verification
- 69 print tests / 11 files PASS after final application change, focused test process exit 0.
- Automatic production preview build OK, latest observed 18:41:28 UTC; no unresolved build errors. Manual build not run.
- Signed-in real HiLine UI, published 94215 template `11f9c35b-c2d7-46a4-9a2f-c7461febee16`: selected stock 044255, preview rendered, PDF button enabled, downloaded one actual production PDF.
- Persisted job: `00f21483-9ebd-45d6-a61c-e38cb5f97c33`, production/pdf, one item, vehicle `00b4cfc1-9a90-4b12-ba04-d78842923817`, VIN `W1KZF8EB9NB044255`, 2022 Mercedes-Benz E 350 4MATIC Sedan.
- QR decoded from PDF's embedded rendered sticker to `https://newlook.dealeriq.co/v/c5761bd641c54a8c`. Requested published URL after mappings: 200, exact VIN/customer screen, no redirect loop.
- Letter PDF 612 × 792 pt; sticker 101.6 × 84.666 mm, 2 columns/3 rows, side 3.968 mm, top 12.7 mm, horizontal gap 4.762 mm, vertical gap zero. Full page and sticker visually inspected: no clipping or missing price digits; $35,998.00 complete.
- Select all 252 blocks and identifies eight exact nonpublic stocks; Keep only verified selections produces 244 selections with PDF enabled. Did not export all 244 or send print dialog.
- Browser page errors zero. Real persisted production-job flow verified; physical phone scan and printer alignment not tested.

## Remaining steps
1. Curtis publishes frontend; database support/configuration are already live.
2. Open `https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print`, refresh, choose Avery 94215, select verified vehicles, then PDF/Print stickers.
3. For Select all, click Keep only verified selections; eight excluded stocks: 168428, 128923, 102754, 015225, 199745, 043235, 123981 (nonpublic), 104751 (hidden/nonpublic). No visibility activation authorized or performed.
4. Print using Actual size / 100%, Fit to page off; check alignment on plain paper before Avery stock.

Verified PDF delivered as `HiLine-Avery-94215-verified-sticker.pdf`. Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app . Frontend published site unchanged by agent.