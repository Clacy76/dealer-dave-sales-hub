# General Dave QR extension — verified scope

## Working
- Manager-configured dealership-wide Talk to Dave destinations within Signage & General QR, with showroom/service journeys, placement/campaign attribution and optional service trade prompts.
- Permanent general `/g/{token}` resolves to `/talk/{token}` only when enabled and approved; vehicle QR remains separate.
- Hashed, expiring public sessions, bounded paginated dealer inventory search, available/public-visible-only results, stale/missing inventory rejection in real mode and honest TEST/feed labels.
- Search supports new/used/CPO, keywords, price/mileage and aged sorting. VIN, stock, saved options and days-in-stock are shown only when supplied; no inferred prices or stock arrival date.
- Approved-photo delivery is wired through a token-checked path and short-lived signed URL; missing photos use an explicit fallback.
- Explicit contact submission and optional trade consent create the CRM request, transcript and requested handoff. Scans/start/search alone create no lead. No marketing enrollment, messages, appraisal values or confirmed booking.
- Campaign edits and print/reprint are audited. Original production reprints revalidate enabled internal Dave destinations.

## Verified
- 90 targeted Dave/inventory/print tests passed; latest preview build reported OK.
- Owner browser and separate anonymous customer browser tested saved inventory: used SUV under $25,000 returned exactly the $22,000 available fixture, not the new $33,000 or sold $19,000 fixtures.
- Database RPC rejected missing consent and invalid secrets; repeated request UUID returned identical turn results.
- Anonymous selected-vehicle consent submission appeared in the consultant handoff page. Service request verified with campaign/location and conversation context.
- Desktop/mobile screenshots are under `docs/dave-qr-screenshots/`; mobile had no horizontal overflow.
- Synthetic QRQA vehicles and TEST leads remain in QA Synthetic Motors. No live dealer records or legacy projects were changed; nothing published.

## Pending / limitations
- This is deterministic inventory search and template-based replies, not full conversational AI inventory reasoning.
- Production rollout remains blocked by approved stable hosting and verified synchronized feed configuration. Refresh reloads saved inventory, not an on-demand provider import.
- Feed import does not yet populate the new verified options, stock-arrival or photo fields automatically.
- No appraisal/calendar/BDC-specific integration, private service-record access, payment promises or automated customer outreach.
- Approved-photo success, lower-role and cross-tenant browser fixtures, physical scans/printers, multilingual public-chat review and broader abuse/load testing remain unverified.
- Existing photo approval/storage and tenant permissions remain authoritative. Current rate controls are per-sign session starts and per-session turn limits; production needs broader abuse monitoring.