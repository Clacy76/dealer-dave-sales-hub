# Supplement: Customer Entry Points, Service-to-Sales and Follow-Up (read-only)

## Goal
Add a supplement to the capability audit covering three customer entry points, service-lane conversion and Dave's follow-up. Every claim cites the actual page, code or database check behind it. Nothing gets published, no data or production systems change, nothing is sent, and no real public link is visited.

## Deliverable
- New section in `docs/dealeriq-2-capability-audit.md`, also saved as `docs/capability-audit/entry-points-supplement.md`
- Extra screenshots in `docs/capability-audit/screenshots/` (prefix `5x-`), copied to Files
- Chat summary with status per entry point and the top gaps

## What gets checked (same template for each entry point)
Route, page and backend function · status (Working / Partial / Missing / Blocked) · exact test case run · how the QR code or link behaves · which attribution details get saved · screenshots · security and consent gaps · recommended fixes.

1. **Vehicle QR** (`/v/$token`, vehicle QR resolver, Dave QR chat): whether VIN/stock attribution happens, whether Dave gets the right vehicle context, what the fallback does, and how the release gate affects it. Proof: read the code and existing tests, read stored QR chats and scans without changing them, and decode the QR on a TEST-only proof.
2. **Salesperson digital card** (`/card/$token`, card lead submission, card events): whether the salesperson is credited, whether Dave's welcome is personalized (confirmed in code or marked missing), how leads route to the card owner, consent, duplicate handling and rate limits.
3. **Dealership signage QR** (`/g/$token`, general QR resolver, signage scans): store, campaign and location attribution, and whether customers can browse the general inventory.
4. **Service-lane to sales**: search the code and data for any existing service-to-trade workflow (service QR journeys, repair estimates, vehicle value, payment comparisons). Report what exists and what doesn't. Specifically check that no savings, values or finance approvals are invented.
5. **Dave follow-up**: what starts a follow-up, cadences, consent and opt-out, quiet hours, which salesperson owns the lead, text/email provider state and the sending lock, duplicate prevention, handoff to a salesperson, and what the existing automated tests prove. Check the 31 stored follow-ups without changing them.
6. **Lead origin end to end**: trace how the source moves from scan, to chat, to customer, to conversation, to deal, using read-only queries on existing test rows. Also check that handoff alerts reach Your Assistant's attention list.

## Screenshots
Signed-in pages only: QR and signage management, card profile, Dave Studio's handling of a QR chat, the follow-up queue, lead detail showing its source, and the assistant's attention list. Public link pages are captured only through code reading or TEST-only targets. If a page can't be reached safely, the supplement says so and why.

## Guardrails
Read-only database queries · navigation only in the browser · no form submits, chats, scans of live tokens, sends or imports · tokens and customer contact details redacted.

## Technical details
- Files to inspect: `src/routes/{v,g,card,talk}.$token.tsx`, `src/lib/qr/*`, `src/lib/cards/*`, `src/lib/crm/inquiry-vehicle*`, follow-up libs and tests, signage libs, attention module
- Database functions to read (definitions only): `resolve_vehicle_qr`, `resolve_general_qr`, `public_card`, `submit_card_lead`, `dave_qr_start/submit/context`, `followup_*`, `alerts_on_qr_scan`
- Run the related test files with `bunx vitest run` and record the results
