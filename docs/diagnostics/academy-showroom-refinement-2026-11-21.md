# Academy showroom refinement — November 21, 2026

## Read-only source review
- Existing Academy snapshot: `dealer-iq-drive-academy-dd897f60767d4d20b3fff0cc87242696`, source previously verified at `0a7c8b0e`.
- Read `src/lib/academy-sales.ts` seven sales stages and `src/lib/academy-appraisal.ts` lesson 2; `src/lib/appraisal-walkaround.ts` supplies 15 labeled **trade-in inspection** stops. No learner records, Academy changes or private transcripts accessed.
- Existing seven showroom stops already covered exact-unit identity, exterior/bed, cabin, technology, safety, powertrain/towing, condition and optional next step. They remain our presentation structure, not Academy's inspection syllabus.

## Concrete gaps refined
- Discovery previously advanced to exterior after the first use answer. It now asks for a real-use example, confirms the priority and offers an optional purchase-price range before continuing. Corrections keep confirmation open; Next/Skip and chapter selection remain available. No credit/contact required. English and Spanish share the state logic.
- Exterior now follows the front→left wheels/body→rear/cargo→right wheels/body order for organized presentation, without assigning any photo to an untagged position. All four tire positions are mentioned without treating the listing image as tire-condition evidence.
- Listed exterior, technology and safety benefits now ask the customer whether that documented equipment helps. Missing equipment remains unconfirmed; no trim-default or installed-option inference added.
- Next-step guidance adds purposeful, authorized safe-drive evaluation; listening to remaining concerns; written terms; delivery checks and consent-based follow-up. This is guidance only, not inspection, sale, booking, delivery or follow-up execution. Existing ordinary OTD/handoff/other questions still leave deterministic tour handling for their established paths.
- No change to approved photo authorization/gallery selection, canonical prices, QR tokens, tenant controls, transcript export, voice transport, UI layout or providers.

## Verification actually run
- `bunx vitest run` on 11 focused test files: **76 passed**. Includes discovery/correction/skip/Spanish rules, actual public text/live handlers sharing the revised journey with mocked dependencies, tenant-selection failure, towing/OTD, inventory filters, reply guards and transcript exports.
- Five fixture browser flows on the actual normal QR route `/v/478afec8180147ba`: 390×844 phone text and mocked voice; 1280×1800 desktop text and mocked voice; 320×850 missing-photo text.
- Resolver/chat calls intercepted: no real scan, customer message or database write. Reused previously authorized approved Silverado image: `naturalWidth=1200`. Failed image produced the existing honest fallback. No stock/synthetic substitute.
- Discovery, all tour chapters, OTD pause/resume and downloadable current-session transcript exercised. Text exports 6,089 bytes; mocked-voice exports 6,266 bytes. No horizontal overflow, page errors or unexpected function calls. Microphone requested zero times for text, once after explicit start for mocked voice.
- Latest available preview build: OK. Temporary verification route removed after checking. Screenshots/scripts are temporary artifacts, not shipped app features.

## Status and boundaries
- **Working in preview:** refined tour rules and guidance; normal customer route remains shared across authorized dealerships, not Silverado-only.
- **Unverified:** audible hardware voice, native recognition/pronunciation, exact VIN towing configuration and unprovided photo-angle tags/inspection evidence. No new inspection capability claimed.
- **Owner access:** existing assignment untouched; no owner-role check or management test was needed/run for this public presentation-only task.
- **Deployment:** unpublished; live site unchanged. No paid calls, production data changes, feed changes or Academy writes. Prior unrelated unpublished work remains on the branch; publication would not be a scoped release of this refinement alone.
- Preview: `https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/478afec8180147ba`.
- Live QR: `https://newlook.dealeriq.co/v/478afec8180147ba` (not opened in this review; opening the real route records a scan).