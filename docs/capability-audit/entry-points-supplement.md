# Supplement: Customer Entry Points, Service-to-Sales, Follow-Up (read-only, Nov 9 2026)
Evidence: source reads, read-only database counts, 84/84 tests passing (followup, qr, dave, cards, attention; 9 files). Nothing was changed, sent, scanned or published. No new screenshots were taken. The related signed-in pages already appear in the main audit's screenshots (signage, profile card, Dave Studio, follow-up, leads, dashboard). Public link pages were not opened, so no live tokens were touched.

Database counts: 3 vehicle QR scans, 9 signage scans, 1 business card, 2 card events, 8 Dave QR chats (2 linked to a customer), 6 follow-up enrollments, 8 consent records. Follow-up touches are only `scheduled` or `skipped`, so nothing was ever sent.

## 1. Vehicle QR — PARTIAL
- Route `/v/$token` → `resolveVehicleQr` (`src/lib/qr/resolve.functions.ts`) → `resolve_vehicle_qr`. It redirects only to a verified, dealer-matched https destination. Otherwise it shows a fallback page.
- Attribution: a `qr_scans` row records the vehicle and dealership. Customers can carry `vehicle_id`, with `source='qr_scan'`.
- Gap: the 2.0 vehicle QR does **not** open Dave with that vehicle loaded. It redirects to the existing DealerIQ destination, which follows the rule to keep legacy routing until you approve. VIN/stock context reaches Dave only through the internal sandbox.
- Test case: scan a TEST token, then check the redirect host, that a `qr_scans` row was added, and that the fallback appears for an unverified target. Logic is covered by `safe-target.test.ts`; the full live scan path was not run.
- Fix: add a 2.0 vehicle landing page with a "Talk to Dave about this vehicle" button that passes the vehicle ID through a server-checked token. Only after you approve.

## 2. Salesperson digital card — PARTIAL
- Route `/card/$token` → `public_card` and `submit_card_lead`. Consent is required, duplicates are matched by email/phone, the lead is assigned to the card owner, submissions are rate-limited, and `customers.card_id` plus `source='business_card'` are set. Viewing the card does not create a lead.
- Gap: the card has **no Dave chat and no personalized Dave welcome**. It is a contact form only. One consent checkbox covers phone, text and email together, which conflicts with your requirement for separate opt-ins.
- Test case: submit a TEST lead twice with the same email. Expected: one customer, assigned to the card owner, with `card_id` set. This was not run, to avoid writing data.
- Fixes: separate per-channel opt-ins; an optional "Chat with Dave for {first name}" button that keeps the card attribution.

## 3. Dealership signage QR — WORKING in code / BLOCKED for submissions
- `/g/$token` → `resolve_general_qr`, then `/talk/$token` → `qrChatContext` and `DealerQrChat`. Context includes the sign, campaign, placement, journey and test flag. Customers can store `qr_sign_id`, `qr_campaign` and `inquiry_source`. Dave searches inventory across the whole dealership deterministically (`dealer-search.ts`, 8 tests).
- Customer submissions are hard-off (`CUSTOMER_QR_SUBMISSION_ENABLED=false`). Customers can chat, but no lead gets created.
- Test case: start a TEST sign session, search "SUV under 30k", and check that results come only from that dealer's unsold stock. Then check that submission stays blocked.

## 4. Service lane → sales — PARTIAL (opt-in only, no valuations)
- Exists: signage with `journey='service'`, a dealer `serviceTrade` toggle and trade script, and `serviceTradeAllowed` (service journey + enabled + consent). The customer can tick an opt-in and type their own year, make, model and mileage. The page states: "No appraisal source connected. Dave does not estimate trade value or pull service records."
- Missing: repair estimates, service records, vehicle valuation, payment/total-cost comparison, and any "favorable only" check. Nothing invents savings or approvals: `safeRewrite` rejects added numbers and financing claims.
- Fix: connect an approved valuation provider plus the dealer's service records system, then add a comparison based on `math.ts` that shows only stored figures.

## 5. Dave follow-up — IMPLEMENTED, sending BLOCKED
- Triggers: enrollment only with stated consent and an active cadence. Database triggers stop follow-up when the customer replies, texts STOP, the vehicle is sold, or a salesperson takes over. Cadences, settings and templates are manager-only.
- Duplicate prevention and sending: the old dispatcher was removed; the lease logic in `lease.ts` has no unsafe fallback. Sending is hard-off (`FOLLOWUP_DISPATCH_ENABLED=false`), and no SMS or email provider is connected. Phone tasks never auto-dial.
- Tests: `engine` (15), `lease` (2) and `call-task` (3) pass. No real send has ever happened.
- Gaps: the proposed lease/task database changes are still unapplied; uncertain-send reconciliation hasn't been built; no provider is connected.

## 6. Lead origin end to end — PARTIAL
- Origin is saved on the **customer** (source, card_id, qr_sign_id, qr_campaign, vehicle_id). The pipeline shows four sources in use: business_card, dave, qr_scan and walk_in. The Dave QR chat links to the customer and conversation.
- Gap: **deals have no source column**, so deal reports must join through the customer. Nothing stores which entry point a deal came from at the time it was created.
- Handoffs: Dave handoff requests appear as critical items in Your Assistant's attention list (`attention.ts`, tests pass) until a person claims and acknowledges them.

## Priority fixes
1. Separate consent per channel on the card form (P0 before launch).
2. 2.0 vehicle QR → Dave with vehicle context (needs owner approval).
3. Save the entry point on deals when they're created.
4. Card → Dave chat that credits the salesperson.
5. Valuation and service-record providers before any trade-up comparisons.
