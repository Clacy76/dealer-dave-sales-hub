# Month-End Push — November 12, 2026

## Verified status

**Working in preview:** manager-authorized Month-End Push preparation in the existing Follow-Up Command Center; editable session draft (enable/pause, calendar window, channel, spacing, monthly cap), live read-only audience review, neutral Dave vehicle message preview, review download, and reply-routing review. These are explicitly **not saved campaign settings, not a durable queue, and not scheduling or sending**. Dealer-specific existing follow-up contact rules and weekly caps are reused. Default window is the last seven dealer-local calendar days; draft defaults off, 72-hour spacing, maximum two campaign contacts/month. These spacing/cap defaults are conservative preparation choices, not an activated dealer policy.

**Owner ASSIGNED:** authenticated current account successfully read its own existing `platform_owners` row; no ownership or grants changed. Platform owner and dealership management remain separate. Campaign audience access checks `is_dealer_manager` on the server and uses only the caller's RLS-protected client, never an admin client.

**No publication, schema/data migration, campaign activation, customer notification, booking, outbound message, provider charge, or schedule creation occurred.** The published site remains unchanged.

## Actual infrastructure inspection

- `FOLLOWUP_DISPATCH_ENABLED=false`; provider adapters additionally require live-send enablement. Campaign preparation never calls either adapter.
- Managed schedules inspected read-only: existing feed-sync and stip-retention only; no follow-up or Month-End Push schedule.
- Deployed database contains no `followup_claim`, `followup_finish`, or `followup_complete_call_task`. Existing lease code deliberately fails closed. No phantom campaign RPC, scheduler or unconnected delivery stub was added.
- Existing database triggers stop enrollment on customer reply/STOP, sold/lost status and takeover. STOP revokes all follow-up channels. Generic high-intent replies can create a staff task through the existing trigger. This is not campaign-specific objection routing or attribution.
- HiLine has **zero follow-up enrollments**, so it does not have a campaign audience. Signed-in review also correctly refused to fabricate missing follow-up contact settings. No real settings were seeded to make testing appear successful.

## Audience/compliance preparation

Only same-dealer leads already enrolled in Dave follow-up enter review. Unknown/closed statuses fail closed, as do purchase, current channel revocation/missing consent, absent affirmative contact-sharing consent, absent contact, stopped/paused enrollments, stored stop reasons and staff takeover. Any ambiguous old enrollment suppresses rather than silently re-enrolling. Current customer statuses observed were new, appointment and sold; the pure planner additionally supports documented open-state labels conservatively.

Channel consent uses latest timestamp, with tied contradictory rows treated as suppression. All reads are explicitly dealer-scoped and RLS-bound. Required snapshots reaching 1,000 rows are rejected rather than advertised as a complete count. There is no customer timezone column; current live preview uses dealer timezone. Pure rules can honor a supplied known customer timezone, but no new timezone data was invented.

Calendar calculation supports February/leap years, month/year boundaries and dealer timezone. Business and quiet hours and shared weekly caps are reused. Existing scheduled/held/claimed/sending/uncertain ordinary touches suppress campaign candidates. Sent/delivered touches share spacing; absent actual attempt timestamps fail closed. Preview recomputation is deterministic and duplicate customers collapse. This is **not** an atomic scheduler reservation or proof of send-time safety across concurrent workers.

No template was treated as a genuine price/special. Offer approval, provenance and expiry storage are absent, so live previews never link an offer. Pure tests cover scoped/current approved offer input and omission of expired, forbidden, unapproved or wrong-dealer offers; this is not a production offer verification contract. Neutral Dave wording does not claim price, discount, deadline, availability or approval.

Reply review identifies STOP, not interested, payment/down/trade, timing and sold-interest cases. It explicitly requires consent and existing successful tools before reporting desk/appraisal/appointment requests. **This is an interactive review, not an active inbound objection router.** Existing service-lane, visit and hard-filter-first comparable aging execution is untouched; campaign alternatives are not automatically selected without persisted customer requirements.

## Validation actually run

- `bunx vitest run src/lib/followup/*.test.ts src/lib/dave/*.test.ts src/lib/deals/math.test.ts`: **260 tests passed in 22 files**, including **64 new campaign tests**. No real notifications/providers/bookings used.
- New pure tests: last seven calendar days, February/leap year, timezone and year/month rollover, configurable window, optout/purchase/takeover/closed/unknown/missing-consent exclusions, tenant isolation, shared spacing/week/month caps, ordinary-work dedupe, uncertain work suppression, deterministic review, customer quiet hours, pause, missing pricing, offer expiry/approval/scope, objections and consented request classification.
- New mocked server tests: staff denied before customer reads, all ten dealer-scoped table reads, contact-sharing versus channel consent, fresh takeover/purchase facts, latest revocation, truncation and missing-rule failure. Only the real management-check RPC is called; no writes or delivery APIs are exposed by this function.
- Existing acquisition/visit/aging/math/voice-delegation/follow-up regressions passed, including tool failures and duplicate request outcomes, unavailable SQL lease/stale claims and failed staff task writes.
- Harness build/typecheck latest result **build OK at 07:42:07 UTC**. Earlier missing `sent_at` projection was corrected to actual `last_attempt_at`; no unresolved compilation error remains.
- Authenticated owner Playwright at actual HiLine follow-up page: draft enable/window edits, actual review failure on missing contact rules, correct `month-end-push-review.json` download (`delivery: blocked`, zero audience), payment-reply review, desktop/mobile rendering. Phone width 390: no horizontal page overflow; no browser page errors. Screenshots inspected. Successful nonempty live audience cannot be verified because HiLine has no enrollments/settings; mocked server/pure fixtures cover populated review without creating live customers.

**Not tested or implemented:** provider delivery errors/retry reconciliation, durable scheduler idempotency, transactional send-time recheck, campaign inbound webhooks, delivered/replied/appointment/sale attribution. No fake successful provider or scheduling test substitutes for those missing contracts.

## Exact remaining blockers

1. Durable manager-only dealer campaign settings, approved offer/provenance/expiry records, review/queue ledger and audited approval contract need isolated schema authorization. No migration is authorized/applied against this shared live backend.
2. Shared ordinary/month-end atomic lease, channel-level suppression and frequency ledger, send-time optout/purchase/takeover recheck, idempotent reservation and stale/uncertain-send reconciliation must pass isolated concurrency/compliance tests before dispatch can be unlocked.
3. Provider idempotency, delivery receipts and inbound reply correlation/objection execution are unverified. Existing adapters are hard-locked; generic database reply tasks are not full campaign routing.
4. Approval and installation of a real authenticated recurring callback/schedule must follow verified durable contracts and final activation approval. No schedule is currently installed for this feature.
5. Genuine warm-intent/last-objection analytics, persisted hard requirements for sold-interest alternatives and outcome attribution are absent. No intent, stock fit, sales or bookings are fabricated; all result counters display Not available.
6. Prior Dave limitations persist: phone-free/alternate-selected-vehicle public handoff contract unavailable, remote appointments pending only, HiLine authoritative stock arrival dates unknown, audible/Spanish voice unverified, no real appraisal/payoff/CPO valuation tool or genuine aggregated acquisition demand. No new bypass was introduced.

## Files changed

- Added `src/lib/followup/month-end.ts`, `month-end.functions.ts`, `month-end.test.ts`, `month-end.functions.test.ts`.
- Added `src/components/followup/MonthEndPush.tsx`; mounted for managers in existing `FollowUpCommandCenter.tsx`.
- Updated `AGENTS.md`, `roadmap.md`; added this report. No existing Dave execution file, role grant, database policy, release gate, production domain or schedule was changed.

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/follow-up

Published site (unchanged): https://newlook.dealeriq.co