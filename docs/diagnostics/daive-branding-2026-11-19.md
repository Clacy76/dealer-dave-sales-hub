# D.A.I.V.E. branding and showroom welcome — November 19, 2026

## Implemented / Working
- Presentation-only default alias resolver maps exact Dave, DAIVE, D.A.V.E. and D.A.I.V.E. spellings to D.A.I.V.E.; distinct names such as Sierra and Dave at Richardson remain distinct. No database substitution.
- Customer and CRM hard-coded display labels, accessibility copy, default print/sticker designs, signage setup labels, onboarding guidance, documentation catalog copy and relevant page metadata updated.
- General showroom welcome reuses the authentic silver DealerIQ Platform logo, removes entry-screen robots, displays the dealership and placement, and presents Meet D.A.I.V.E. / Dealer AI Virtual Expert, Find your next vehicle, inventory/compare/features copy and prominent Start chat.
- AI identification, optional affirmative follow-up consent, sensitive-data warning and existing draft legal links retained. Existing start/inventory/turn/submit control paths remain unchanged.

## Exact destination verification
- Authorized existing Clay Cooley VW of Richardson mapping: https://newlook.dealeriq.co/g/7bd96accc2b58761d213940d0c0f29ac
- Hosted read-only check followed to https://newlook.dealeriq.co/talk/7bd96accc2b58761d213940d0c0f29ac; no session started.
- Local preview followed that same token from /g to /talk and rendered correct dealer, D.A.I.V.E. identity, silver logo and enabled Start chat at 320×780, 390×844 and 1280×1800. No horizontal overflow, entry robot or page errors. Privacy, Terms and AI/consent draft links present.
- Screenshots inspected at narrow mobile and desktop. No real or paid chat initiated; conversation behavior beyond the welcome was deliberately not exercised.

## Actual checks
- 45 focused test files / 352 tests passed (print, dealer persona preservation, Dave, CRM, onboarding and agent-team rules).
- Latest preview build: build OK at 16:00:30 UTC, after correcting a demo speaker-discriminator error. No unresolved build errors at that check.
- git diff --check passed.
- No live data writes, permissions changes, billing changes, customer contact, QR mapping updates or publication.

## Remaining surfaces / deliberately preserved
- Saved dealer greetings, names, transcripts, published signage/sticker snapshots, cadence labels and legacy destination/sign lookup names remain untouched. Existing saved designs can still print old copy until explicitly edited/versioned by the dealer.
- Model instructions, fallback replies that can be spoken, voice-preview text and pronunciation remain unchanged; generated or historical reply bodies may still say Dave. This pass does not rewrite conversation history or voice behavior.
- General internal assistant's separate “Your Assistant” default remains intact, rather than changing another configured identity. Default sales-agent label is D.A.I.V.E.
- Versioned legal policies/authorization bodies are unchanged; no new legal version or silent acceptance changes.
- Existing PDF manuals, screenshot artwork, embedded third-party branding and HiLine installation references to the stored Showroom Dave record were not regenerated. Manifest already uses D.A.I.V.E.
- No exhaustive signed-in CRM walkthrough or physical-device/PWA check was run; customer welcome checks were public and no-cost.

## Owner and deployment scope
- Owner ASSIGNED per prior verified Curtis owner setup; no grant changed or independently re-audited in this UI pass. Administrator controls unchanged and outside scope.
- Needs deployment: this is preview/source only. Publishing the branch would also deploy preceding unpublished work (including the compact assistant/theme/date work, QR reply-performance fix and other accumulated CRM changes). This pass does not establish a clean production-only release baseline.
- Do not publish the entire branch automatically. Review/stage the approved source change against the known live baseline first; no backend migration is required for this branding/welcome pass.