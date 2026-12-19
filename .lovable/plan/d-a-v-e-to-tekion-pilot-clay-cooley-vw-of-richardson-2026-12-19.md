# D.A.V.E. to Tekion pilot: Clay Cooley VW of Richardson

One rooftop, one test VIN, one CRM (Tekion). First write-back goal: the customer and a confirmed appointment. DealerIQ stays the front door (QR, first answer, consented handoff); Tekion stays the system of record.

Read-only review. Nothing was edited, written, sent or published to produce this. Counts below are from the live database on Dec 19 2026; no customer details were read.

## Current state

| Step | State | Evidence |
|---|---|---|
| Scan a vehicle QR, permanent link | Built | `/v/$token`, `resolve_vehicle_qr`; printed Richardson QR fixed Dec 10 (roadmap) |
| First answer for the exact VIN | Built | `vehicle-chat.functions.ts`, `vehicle-chat-turn.server.ts`, `vehicle-intel.server.ts` (NHTSA by VIN, quoted sources), `guardReply` |
| Verify and continue the same session | Built | Email-code sign-in, `vehicle_chat_claim`, `/my-chats` |
| Guest first answer without sign-up | Built, off at Richardson | `lot_guest_*`; Richardson has no Guest Mode setting saved, so the strict default applies |
| Consent, then hand off one prospect | Built | `vehicle_chat_submit`: affirmative consent, name/email/phone, store, source "vehicle QR", vehicle, transcript, handoff requested, audit row |
| Concise needs in the handoff | Preview/test only | `needs.ts` feeds the chat; the handoff carries the transcript and a note, not a short needs summary |
| Salesperson assignment kept | Built, partly | A returning customer keeps their salesperson; a new one is unassigned until someone claims (`claim_handoff`, `assignment_guard`) |
| Repeat request without duplicates | Built, DealerIQ side only | Same chat returns the existing request; same email or phone reuses the customer and never changes it |
| Appointment shown as requested | Known gap | The request is only text in a note ("NOT booked; staff must confirm"). `appointments.status` has scheduled/completed/no_show/cancelled, no "requested"; Richardson has 0 appointments |
| Arrival confirmation by a manager | Built, preview only | `league_confirm`, `arrival_confirmed_at` (migration 0146, unpublished screens) |
| Any write to Tekion | Not built | Tekion appears only as an inventory-feed provider label marked "Needs Configuration" (`feeds/providers.ts`). No outbound customer or appointment code, no delivery queue table, no external ID columns |
| Retry/error visible to staff | Not built | Nothing records an outbound delivery attempt |
| Cloudways connector | Not visible to me | Repo holds only inventory helpers (`scripts/sftp-relay`, `scripts/cloudways-bridge`); none writes to a CRM, and none is confirmed running |
| Richardson inventory | Known blocker | 373 vehicles, all marked not shown to customers; the SFTP feed is active but its last 7 days show 120 failed runs and no success |
| Store team | Built | 24 store members; 4 of 4 customers assigned |
| "Verified QR chat testing" draft | Not verified | Exists (27 days old, own test database, behind main); its contents are not readable from here |
| Vehicle chat with "show to customers" off | Not verified | 11 Richardson vehicle chats and 1 submitted handoff exist, but I did not open the test VIN's page |
| Who is recorded as creator of a QR lead | Not verified | The function picks the first manager-level member; administrators now hold owner rows in every store and are not excluded there |

## Single biggest blocker

There is no authorized Tekion write path. Nothing in the repo or in what I can see grants DealerIQ a Tekion partner agreement, sandbox, or customer/appointment write scope. Until Syed has that in writing, the pilot can only prove the DealerIQ half; steps 4 to 6 below cannot be built honestly.

## What Syed needs confirmed with Tekion

- Partner or dealer-authorized API access for this one rooftop, with a sandbox tenant separate from production.
- Scopes: customer read (to find a match), customer create/update, appointment create, appointment status read. No deal, credit, service or inventory write.
- Whether a salesperson can be set on the customer and appointment, and how staff are identified.
- How Tekion matches an existing customer, and whether it accepts a caller reference so a repeat send does not create a second record.
- Whether appointment status comes back by notification or must be polled, and the rate limits.
- Contact-preference and do-not-contact fields, and that DealerIQ must not overwrite them.
- Sandbox test data: one synthetic customer, one test VIN and stock number present in the sandbox, one test salesperson.
- Credentials delivered only into Project Settings → Secrets or the connector host; never in chat.

## Minimum implementation order

1. Pick the test VIN and make that one car shown to customers; fix or bypass the failing daily feed for it. No other inventory change.
2. Add a real "requested" appointment: a request row linked to the handoff with wanted day/time, shown to staff as Requested and to the shopper as "requested, not confirmed". Staff confirm turns it into a scheduled appointment.
3. Add a short needs summary (store, source, VIN/stock, stated needs, current salesperson) to the handoff, built from customer-stated facts only.
4. Add one delivery record per handoff: status (pending, sent, failed, confirmed), attempts, last error, Tekion customer and appointment references, one stable key per handoff. Staff see the status and a Retry button on the lead.
5. Build the Tekion sender behind a per-store switch that is off by default and allowed for Richardson only: find-or-create customer, create appointment, never overwrite owner or contact preferences. Where it runs (the app's server or the planned Cloudways host) is decided once Tekion's network rules are known.
6. Read appointment status back; only a Tekion or staff confirmation flips Requested to Confirmed on both the staff board and the shopper's chat.
7. Record three timestamps for the report: handoff delivered, appointment confirmed, arrival confirmed (existing manager confirmation).

## Go/no-go tests (synthetic customer, Tekion sandbox only)

| # | Test | Go when |
|---|---|---|
| 1 | Scan the test car's QR on a phone | Page opens to that exact car |
| 2 | Ask one question | Answer names the right year/make/model and uses only facts for that VIN |
| 3 | Verify by email code, reopen | Same conversation continues |
| 4 | Decline consent | Nothing appears in DealerIQ leads or Tekion |
| 5 | Consent and request a test drive | One lead with store, source, VIN/stock, needs and salesperson; shopper sees "requested" |
| 6 | Sandbox delivery | Exactly one Tekion customer and one appointment, references stored |
| 7 | Submit again, same contact | Still one customer and one appointment in both systems |
| 8 | Customer already has a salesperson and a do-not-call flag | Both unchanged after delivery |
| 9 | Tekion unreachable | Lead shows Failed with a reason; Retry succeeds without a duplicate |
| 10 | Tekion or staff confirms | Staff board and shopper both show Confirmed; never before |
| 11 | Other stores | No delivery attempt for any other rooftop |

No-go if any of 4, 7, 8, 10 or 11 fails.

## Outcomes for Syed and Will

- Handoff delivered: time from consent to a stored Tekion customer reference.
- Appointment confirmed and shown: time from request to Confirmed on both screens.
- Arrival to sign, 45-minute goal. Suggested budget, to be measured rather than assumed: 5 min greeting with the car pulled up, 15 min drive, 10 min numbers, 15 min paperwork. The handoff's needs summary is what makes the first five minutes possible. DealerIQ records arrival today; the signing time would come from Tekion or a manager's entry.

## Out of scope

Service conversion, the employer program, any second connector, any other rooftop, and any CRM rewrite.

## Technical details

- New data: an appointment-request record and a per-handoff delivery record, both dealer-scoped with staff-read-only access and writes through security-definer functions.
- The sender reads only the consented handoff; the stable key is the conversation ID.
- Verify first, before building: whether a vehicle chat starts with "show to customers" off, and whether `vehicle_chat_submit` should exclude administrator-granted owner rows when choosing the creator.
- A second draft, "DAVE — Richardson QR-to-CRM pilot", was being created on this project while I reviewed; I did not create or change it.
