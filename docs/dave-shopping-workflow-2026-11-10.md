# Dave shopping increment — November 10, 2026

## Working in preview
- Vehicle QR retains the exact original inquiry/VIN; selection changes the active conversation vehicle without starting a new chat or overwriting original attribution.
- Authorized dealership signage has no initial car. Existing sign/campaign/service settings and consented submission contracts remain in place.
- Active salesperson cards now offer text shopping with salesperson attribution. Conversation is page-local; only an explicit existing card-form submission shares a capped recent conversation excerpt with that salesperson.
- Server-validated same-dealer available, public-visible inventory search; seats from cached VIN-matched verified specifications; body style, keywords, price and mileage filters. Sold/missing/private units are excluded. Unknown seating never qualifies as verified family capacity.
- Compact horizontally swipeable cards, stock/price/mileage/seats, authorized approved photo signing or Photo unavailable, two-car comparison and Talk about this one.
- Service-lane first question asks what the customer drives now, without upgrade pressure, appraisal claims or private service access.
- Payment explorer uses existing pure amortization with explicitly selected/editable illustrative APR, term, down, optional customer-assumed trade equity, entered taxes/fees and target payment. Credit band remains local, unsaved and unsent; it does not choose a rate or reject eligibility. Unknown taxes/fees are conspicuously excluded, not guessed. Negative equity raises financing.
- Text and existing vehicle hands-free relay share the consultative policy and server shopping context. A resumed vehicle voice call reads the same selected-car transcript. Original inquiry attribution remains unchanged.
- Customer credit-score phrases are redacted before persisted text/voice turns; this is not a general sensitive-data detector. Do not enter private finance records in chat.

## Actual verification
- **109 tests passed** in 10 files: Dave suite plus deal math; 17 new shopping tests.
- Independent math check: fictional $30,000 Expedition, $2,000 down, zero assumed trade, 22% illustrative APR, 72 months = **$28,000 financed and $703.53/month** before unknown taxes/fees. This is a test example, NOT the real Expedition price or a lender quote; 580 is not used as an approval or rate input.
- Real Hiline 2017 Regal QR: exact vehicle/dealer; service question answered; payment input controls exercised at 390×844 and 1280×1800. No horizontal page overflow or page errors.
- Hiline inventory alternatives correctly showed **0 public matches**: actual Hiline cars are not published/public-visible. No hidden Expedition price or stock was disclosed as a selectable public alternative.
- Existing clearly labeled QA Synthetic Motors fixtures: two public cars rendered, selection changed from $22,000 to $33,000 car, and Dave correctly answered $33,000 on the next turn. Scenario controls exercised. This is synthetic-fixture verification, not live dealership inventory validation.
- Existing TEST service sign and salesperson card: service conversation exercised through UI; card displayed Curtis Lacy attribution. No contact form was submitted, no lead/credit application/outbound was created by these checks. Anonymous chat turns were stored in the existing chat tables.
- Latest automatic validation observed: **build OK, 19:55:02 UTC**. No unresolved build errors observed.

## Needs configuration / blocked / not verified
- **LIVE inventory not verified.** The UI labels saved available records honestly. No active fresh feed was verified; feed activation remains blocked by existing transport/egress/isolation prerequisites. No feeds or photo ingestion were enabled.
- **Hiline public alternatives/prices/photos need dealer authorization/configuration.** Public cards exclude hidden stock. Matching approved photos remain absent; no substitutes were invented.
- **APR credit-band administration is not shipped.** The explorer has editable shopper illustration assumptions (8%, 15%, 22% examples), not persisted dealer credit-band rate sheets. No rate is automatically assigned from a score. Dealer-approved scenario administration requires a reviewed authorized persistence contract.
- **Voice parity incomplete.** Vehicle hands-free relay integration is code-level only for this increment. Real phone audio, VAD/barge-in, spoken selection and after-hours audible behavior remain unverified. Signage and card shopping are text-only; they do not falsely advertise connected live voice.
- Vehicle selection buttons are disabled during an active live call. End the call, select by text/card, then resume the same chat. Fully seamless selection while speaking is not implemented.
- Selection is explicit via cards, not an automatic arbitrary spoken model switch. Context persists in the existing vehicle/sign transcript; card memory lasts only for the current page.
- Signage's existing legacy inventory/request section remains alongside the new shopping panel. Its existing explicit team-request selection governs submission; the new discussion selection does not silently alter a CRM inquiry. Atomic discussion-selection-to-submission binding needs a reviewed database contract.
- Signage turn admission/idempotency remains in the existing RPC; the server conditionally replaces only its own admitted reply. No new schema or permissive policy was introduced. High-concurrency reply replacement is not independently stress-tested.
- Credit provider/application/pull, verified appraisal/payoff, actual booking, automatic follow-up remain disconnected/locked. Appointment requests are NOT bookings. No dealership hours were asserted; separate after-hours end-to-end check was not run in this increment.
- Existing corporate access, role narrowing and DealerSync roadmap blockers remain unchanged. **Owner status: UNVERIFIED this turn**, no grants altered; production MFA/administrator controls preserved, not independently re-audited here.

## Reference and coordination
Read DealerIQ Academy Scout curriculum and sales-process scenarios from a read-only snapshot: needs-first discovery, verify exact VIN equipment, longer-term interest tradeoff, respectful optional next steps. Preserved Scout-derived vehicle voice transport/turn lifecycle and existing voice selection. No remote Academy code changed and no pending background agent was launched; all work this turn is complete or explicitly listed above.

## Deployment and links
**Preview only; nothing published. No DNS, legacy redirects or production customer changes.** Backend remains shared; no migrations were applied.
- Real Regal preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/8e6cd1c3b4d44880
- Synthetic vehicle test: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/7edaa5b9226f458e
- TEST signage: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/talk/e1949ad283450a3f409640a7c249c9f2
- Synthetic-dealer salesperson card: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/card/67ac1f2ae2f34854
- Published site (unchanged): https://newlook.dealeriq.co