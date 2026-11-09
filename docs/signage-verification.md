# Signage & General QR Codes — verification

## Working
- Print Center links to `/d/$dealershipId/signage`; separate general QR resolver is `/g/$token`. Vehicle `/v/$token` and sticker/addendum exports were preserved.
- Six editable starters with previews: showroom, window inventory, test drive, counter/card, service and general promotion. Logos/backgrounds accept dealer-uploaded PNG/JPEG, not unverified stock promotion claims.
- Letter (8.5×11), 11×17, 18×24 and 24×36-inch pages. PDFs rasterize at 300 DPI with exact physical-size pages. QR uses fixed black/white, four-module quiet zone, 25-mm minimum and safe placement checks.
- Saved drafts/changes, duplicate with fresh token, permanent identity guard, manager-approved editable destinations, owner-controlled stable-origin configuration, immutable export/reprint snapshots and audits.
- Anonymous requests counted per sign, campaign and configured placement, with card-owner attribution. Counts are not unique shoppers or confirmed physical visits; no IP/GPS stored. Scans alone never create leads.
- Existing digital card capture remains consent-gated. External Dave/service/test-drive page capture or handoff is not a connected integration.

## Verified DealerIQ materials
Inspected read-only marketing project `489cde3d-d4b7-4ad0-9e26-add77d713138`, particularly `signup-extras.tsx`, sign planner and signage sections. Imported its actual banner/A-frame mockups and logo. Small Powered by DealerIQ branding and showroom/window/counter/service placements are adapted from source. Meridian Auto Group is explicitly fictional. These images are reference mockups, not editable production templates; the editable starter layouts are new adaptations. No checkout prices, fulfillment guarantees, financing claims or uptime promises were imported. Source project and legacy production were not changed.

## Tests and evidence
- 39 printing/QR tests passed, including exact four-size PDF geometry and QR decode with four-module quiet zone.
- Signed-in owner UI: save, edit with same token, reload, duplicate, PDF/PNG/SVG downloads, audited original snapshot reprint, same-dealer card destination and mobile no horizontal overflow.
- Direct authenticated requests reject production without configuration, cross-dealer digital card, permanent token mutation, unsafe external URL and invalid QR size.
- Active TEST card sign returned honest fallback without a stable domain; its anonymous scan count read back through the UI.
- New leaf routes have unique DealerIQ metadata. Latest automatic build: OK; browser checks had no page errors.

Screenshots are in `docs/signage-screenshots/`: desktop, mobile, materials, scan analytics and PDF proof.

## Pending / limitations
- **Blocked:** stable published domain approval and publication before production permanent QR exports; this request did not publish anything.
- **Needs Configuration:** verified existing dealer Dave/inventory/service/test-drive/contact URLs. URLs are restricted to the dealership website or configured DealerIQ dealer path; custom third-party domains and query-string redirect parameters are deliberately rejected.
- No successful live redirect to a published sign/card domain was exercised because no stable domain is configured.
- Consultant/inventory-staff and independent cross-tenant account RLS journeys remain untested; role helper tests and cross-dealer destination rejection are not substitutes.
- Physical phone/printer verification, native-language localization and external lead/handoff attribution need their prerequisites. No manufacturing/installation service is connected.
- Sign picker loads latest 100 designs and history loads latest 50 exports; full database pagination/search at larger scale remains pending.
- Two `[TEST]` sign drafts and one active synthetic card-sign QA record plus TEST destination/export/audit records remain for inspection. No customer messages were sent.

## Main changed files
- `src/components/print/SignageStudio.tsx`
- `src/routes/_authenticated/d.$dealershipId.signage.tsx`
- `src/routes/_authenticated/d.$dealershipId.print.tsx`
- `src/routes/g.$token.tsx`, `src/lib/qr/general.functions.ts`
- `src/lib/print/signage.ts`, `signage-render.ts`, `signage.test.ts`, `AGENTS.md`
- `drizzle/migrations/0033_general_signage_and_qr.sql`, `0034_signage_validation_and_reprint.sql`
- `src/assets/signage/*.asset.json`; verified logo favicon and root icon declaration