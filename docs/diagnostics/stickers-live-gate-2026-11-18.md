# Live sticker gate — November 18, 2026

## Hiline: first-hand, read-only diagnosis
- `/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print` reachable signed-in.
- One published 94215 design: `11f9c35b-c2d7-46a4-9a2f-c7461febee16`, Avery 94215 sticker, 101.6 × 84.666 mm, 2 columns × 3 rows. Other inspected 90 × 65 mm designs are drafts.
- Database counts: ZERO print_connections and ZERO vehicle_destinations for Hiline. Browser select-all showed 252 selected saved vehicles requiring verified destinations. No records changed.
- `create_print_job` requires published template, tenant vehicle identity, verified destination and `print_mapping_safe`; `print_job_guard` repeats current destination and physical-layout validation.
- A portal public_token is not an installed vehicle_destinations mapping. Although permanent `/v/{token}` QR is owner-approved elsewhere, this batch RPC still requires the existing trusted mapping contract. This change does not invent mappings, activate tokens, broaden that contract or bypass it.
- Choosing 94215 now selects the existing published version; Print/PDF stay blocked only for missing trusted connection/mappings (with adjacent links to existing manager setup).

## Narrow workflow repairs
- Stock automatically selects matching published designs only, never newer drafts. Drafts remain selectable in Design studio for editing/publishing.
- Live preview and export derive from the same unchanged published config, selection and resolved stock layout. Unsaved designer edits invalidate production selection rather than displaying edits but printing a saved different version.
- Live preview refreshes when connection, mappings or selected version changes; old asynchronous photo results cannot overwrite a new proof.
- Default Print/PDF/QR exports are production, with loading/read failure, permission, design, batch, geometry and destination blockers visible next to Print stickers.
- Removed everyday synthetic checkbox. Collapsed manager test printing exposes Print Test Sheet; local watermarked output uses synthetic URLs and grants no destination approval. No physical printer job sent during QA.
- Existing RPCs, RLS, trusted URL recognition and tenant guards unchanged. Existing exact verified source is recognized; no new QR-source authorization inferred.

## Verification actually run
- All print tests: **64 PASS**, 10 files, focused command exit 0, rerun after final code change.
- Latest automatic production build/typecheck: **build OK**, 18:30:37 UTC, after final application change. No manual build command or separate build exit code claimed.
- Signed-in actual Hiline data read: 94215 published selected; connection + vehicle blockers visible; Print disabled; Open DealerIQ connection reaches existing manager setup.
- Signed-in QA dealership with browser-isolated approved design/vehicle/connection/mapping fixtures and intercepted create_print_job/readback: actual PDF download and popup `print()` handoff reached; no shared print-job/config/inventory writes. Provider/physical printing suppressed.
- Two simulated production requests used exact QA tenant, published template, selected vehicle and resolved 94215 layout. Missing-size published design and missing-link variants remained disabled; switching back restored published 94215. Separate manager TEST popup title/watermark verified without production RPC.
- PDF: one Letter page (612 × 792 pt), sticker 288 × 239.9981 pt (101.6 × 84.666 mm), left 3.968 mm/top 12.7 mm. Print popup matched those exact dimensions.
- Preview and extracted PDF raster **identical pixel-for-pixel**, 1200 × 1000 px. PDF QR decoded to exact configured synthetic QA HTTPS source. Full formatted $123,456.78 retained.
- PDF rendered with pdftoppm and visually inspected: no clipping, overlap or missing price digits found. Test popup watermark present. Mobile 390 × 844 blockers inspected: no page overflow. Browser errors: zero in final run.
- Real database accepted production print-job writes, live configured QR destination reachability and physical paper alignment remain UNVERIFIED, intentionally not exercised or configured against real records.

## State and links
- Owner: existing verified grant remains ASSIGNED; unchanged, no new grant requested.
- Implemented: workflow repairs and actionable blockers. Missing: Hiline trusted connection and verified vehicle mappings, requiring authorized manager review.
- No real dealer records changed, no destination activated, no publication or domain changes.
- Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app
- Published site unchanged: https://newlook.dealeriq.co
- Hiline print route: `/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print`; manager setup is its existing DealerIQ connection and Design studio tabs.