# Clay Cooley VW of Richardson showroom QR — November 19, 2026

## Diagnosis
- Exact authorized dealership: `9a8a1f4c-9214-4462-a0f4-74ce194f03f6`, Clay Cooley VW of Richardson, not Claycooley Sherman.
- Initially no rows in signage_settings, dave_qr_settings, signage_destinations or signage_signs for this tenant. No published agent displayName; existing public assistant defaults to Dave, not Sierra. No name/agent configuration changed.
- Signed-in owner signage page reproduced `Not set up · TEST mode` and missing confirmed published address. TEST was the unconfigured generator's safe default, not a paid-plan gate or broken export.
- General showroom QR uses signage_export and permanent `/g/{token}` resolving to `/talk/{token}`. Vehicle stickers use separate vehicle_destinations/create_print_job and were not changed.

## Authorized live changes
Used the existing signed-in owner UI at `/d/9a8a1f4c-9214-4462-a0f4-74ce194f03f6/signage`, without service-role bypass:
1. Create dealership QR: one approved internal Dave destination, one active Showroom Dave sign, enabled QR settings initially test-only.
2. Owner confirmation of existing production origin `https://newlook.dealeriq.co` (homepage HTTP 200); no domain or hosting change.
3. Switch to live customers: exact dealership `dave_qr_settings.test_only=false`.
4. Generate QR PNG and PDF through production signage_export, yielding two durable production export jobs/audit entries. No physical print.

Live URL: https://newlook.dealeriq.co/g/7bd96accc2b58761d213940d0c0f29ac

Verified redirect: https://newlook.dealeriq.co/talk/7bd96accc2b58761d213940d0c0f29ac

Sign ID: `558404f5-4e5c-4181-a8e8-67af944d0110`. Store mapping is internal_dave, approved and exact-tenant. Sign assigned_to is null, journey showroom; no selected vehicle or salesperson. Public context reads correct dealer, assistant Dave, test=false and serviceTrade=false.

## Checks actually run
- Curtis's injected authenticated session opened the actual authorized owner management/signage page; controls successfully executed existing RLS-protected writes and signage_export.
- Generated production PNG decoded with existing jsQR to the exact live URL above.
- Actual production PDF downloaded (153,547 bytes); production export snapshot URL matched PNG URL. PDF itself was not separately rasterized/decoded.
- Anonymous hosted browser followed `/g` to `/talk`, rendered correct store and Start chat with no TEST label; no chat started, no leads/contact records or alerts sent. Page errors: none.
- Signed-in generated sign visually inspected: no TEST watermark; Active · Live mode, print/PDF/QR controls available.
- Existing dealer-qr and signage tests: 2 files, 15 tests passed, including consultant/owner production-origin boundaries. No new permission logic or schema/migrations.
- No application code edited; no new compilation was needed. Observability build error file had no available entries; this is not a fresh build claim.

## Scope and release
Curtis owner ASSIGNED unchanged; no role grants. No other dealership, billing, feed, vehicle visibility/sticker mapping or sandbox configuration changed. No paid AI calls, customer contacts or external alerts.

Hosted publication settings read at completion: public, last published `2026-11-18T23:48:56.567145Z`, has_unpublished_changes=false before this documentation-only commit. There were no unrelated unpublished application changes at that time. This fix is live database configuration using already published behavior and needs no frontend publication. This diagnostic/roadmap commit may itself appear as unpublished documentation; do not publish the entire branch for it.

Remaining: Curtis can refresh Dealership QR & Signs and use Print sign, Download PDF or QR image in the top Showroom Dave section. Lower Gallery/designer intentionally retains separate TEST downloads for drafts. Physical printing and a separate store Admin session were not exercised; owner path was verified. No publication performed.