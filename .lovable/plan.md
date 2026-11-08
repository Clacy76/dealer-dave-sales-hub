# DealerIQ Sales Hub — Rollout Plan for Hiline Motors and Volkswagen of Richardson

No code changes yet. We do not assume access to the old production database or its credentials. Every import comes from a source the dealer has authorized: an export, a feed or an API key.

## 1. Current state (audited 8 Nov 2026)

| Capability | Status | Evidence |
|---|---|---|
| Inventory: manual entry, CSV upload with mapping, preview, errors, history, safe re-import | Working | inventory routes, `commit_inventory_import`; 33/33 automated tests pass |
| Dealer feeds: API, scheduled CSV, XML, FTP/SFTP | Missing | no server endpoints, no scheduler, no XML parser |
| Sticker designer, Avery sheets/single labels, PDF, PNG/SVG QR, print history | Working (in software) | print portal; 6 templates and 10 print jobs saved |
| Production QR printing | Blocked | 0 trusted connections and 0 verified vehicle links |
| Physical printing and phone scanning | Not tested | — |
| Dealer isolation, roles, super-admin, audit log | Working | row-level security helpers, 1 platform admin, SQL tests |
| Invitations | Partial | shareable link only; no email sender |
| Password reset | Missing | — |
| Digital business cards, Dave, leads, conversations, appointments, follow-up, finance/trade-in, Academy, Marketplace | Placeholder or missing | `modules.ts` lists them as planned; no tables |

## 2. Key decision: where the QR points

Today the rule is that QR codes open existing DealerIQ vehicle pages. Re-stickering means printing new permanent QR codes. Planned recommendation: point each QR at a permanent Sales Hub address `/v/{public_token}`, which redirects to the verified DealerIQ page today and to the Hub's own vehicle page and Dave later. The printed sticker never has to change.
- This reverses an earlier owner rule, so Curtis must approve it explicitly (Phase B gate).
- It also requires a stable domain before any production stickers are printed. Do not print against a preview address.

## 3. Phases and acceptance tests

### Phase A — Foundations (1 week)
- Password reset page, email sender domain for invitations, onboarding for both dealerships (separate tenants, with locations).
- Remove the synthetic QA dealership from what dealers see.
- Acceptance: a user at Hiline cannot read any VW Richardson row (SQL and browser tests); an invited consultant receives the email and signs in; a reset link works.

### Phase B — Permanent QR and scan tracking (1–2 weeks)
- A public `/v/$token` page and redirect resolver: only safe targets, only within the same dealer, and an inactive vehicle shows a "no longer available" page rather than an error.
- A `qr_scans` table recording time, vehicle, source sticker and consultant reference. No personal data.
- Re-sticker workflow: batch by lot or location, print queue, and "printed" or "applied" confirmation per vehicle.
- Acceptance: a QR decoded from the PDF matches the expected address exactly; a sold or missing vehicle shows the fallback page; a token from another dealer is rejected; a phone scan and a test print on HP, Epson and M220 are done by staff and recorded as manual tests.

### Phase C — Dealer feeds (2 weeks)
- Feed sources per dealer: HTTPS JSON/CSV/XML pull with saved field mappings, an API key held server-side, and SFTP only if the provider confirms it is supported.
- A scheduled server endpoint (managed schedule) runs `commit_inventory_import` with the same rules as today: idempotent, conflicts recorded rather than applied, never delete, and missing vehicles only flagged after a clean full snapshot.
- Run history, last-success and staleness banner, alerts on failure.
- Blocked until we receive: each dealer's feed provider (for example vAuto, HomeNet or Dealer.com), the delivery format and written authorization.
- Acceptance: the same feed twice gives 0 changes; a price change updates the price but keeps the token and QR; a malformed or empty feed changes nothing; manual edits survive.

### Phase D — Consultant digital business cards (1 week)
- `consultant_cards` (photo, title, phone, languages, approved by a manager), a public card page `/card/$slug`, vCard download, personal QR, lanyard badge PDF.
- Consultant reference attached to vehicle QR scans and leads.
- Acceptance: deactivating a consultant hides the card and redirects to the dealership while keeping history; another dealer's card cannot be edited.

### Phase E — Lead CRM and appointments (2 weeks)
- `leads`, `lead_events`, `appointments` scoped by dealer; routing that follows the existing `lead_routing` setting; consultant "My Leads"; manager reassignment.
- Appointments use location business hours and check for conflicts.
- Public lead/appointment form submitted through a server endpoint with validation, rate limits and spam protection, tied to one dealer by token.
- Acceptance: a lead from a QR scan on a consultant's card is assigned to that consultant; double-booking is rejected; one dealer cannot see another's leads.

### Phase F — Agentic Dave (3 weeks)
- Server-side Dave using Lovable AI with a fixed set of tools: search inventory, vehicle details, create lead, propose or book an appointment, request a callback.
- Safeguards: tools are limited to the dealer and the session; every action is logged in `dave_actions`; prices come only from stored data; no credit or finance decisions; staff can take over or pause; consent is captured; English and Spanish.
- Embeddable website widget keyed per dealer with an allowed-origins list.
- Acceptance: scripted conversations; Dave refuses to change prices or approve finance; a widget key works only for its dealer and origin; a staff takeover stops Dave replying.

### Phase G — Academy and Marketplace (blocked until provided)
- Academy: an authorized API or export for training status, read-only. Marketplace: a listing export or syndication feed.
- Both are blocked until the endpoints, credentials and terms are supplied. Until then they stay placeholders labelled Needs Configuration.

Follow-up automation and finance/trade-in come after Phase G and need an SMS/email provider and a lender provider.

## 4. Migration and rollback per dealership
1. Get the inventory export and the old QR/vehicle URL list from the dealer (no database access needed).
2. Import into a staging run and reconcile counts by VIN and stock number; sign-off by the dealer manager.
3. Pilot one lot row: print and scan 10 vehicles.
4. Full re-sticker in batches. The old system stays live in parallel for 30 days.
5. Rollback: a QR redirect can be pointed back to the legacy URL per dealer with one setting change, so stickers stay valid. Imports are reversible by batch, and the audit log is kept.
- Go/no-go checklist: isolation tests pass, a security scan is clean, a published stable domain is set, scan tracking is verified on phones.

## 5. Next executable steps (once approved)
1. Phase A: password reset page, sender domain, create both dealerships, isolation tests.
2. Phase B schema: `qr_scans`, a redirect resolver function, the `/v/$token` route and tests.
3. Ask Curtis for: QR destination approval, the domain, each dealer's feed provider and format, and the Academy/Marketplace endpoints.
4. Add the rollout to roadmap.md. This could not be done in plan mode; it will be the first edit after approval.
