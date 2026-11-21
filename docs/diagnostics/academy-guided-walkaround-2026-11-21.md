# Academy-grounded public QR walkaround — November 21, 2026

## Delivered in preview

Normal customer QR `/v/$token` now offers **Walk me around this vehicle**. It starts the existing authorized text chat (no microphone on browsing), asks intended use, then guides seven stops:

1. Exterior and bed — published color and actually listed accessories; missing bed dimensions/load limits remain unknown.
2. Cabin — documented seating/interior, driver included, family/access questions; no child-seat-fit guarantee.
3. Technology — only listed compatible-phone/audio/navigation features; parked setup.
4. Safety — only non-optional VIN/listing equipment, practical benefits, no airbag counts or crash-avoidance guarantees.
5. Powertrain/towing — recorded engine/transmission/drivetrain; trailer loaded weight, payload, tongue/pin load, GCWR and actual package/axle/bed/label checks.
6. Condition — published used/new classification and mileage; no invented inspections, damage-free condition, service history, tire life or reliability.
7. Next step — recap actually visited areas and unresolved checks; optional comparison, inspection or test-drive request, never an automatic lead or booking.

Controls include stop selection, previous/next, continue beside the latest answer, and end; voice delegates equivalent spoken next/back/skip/end and discovery answers to the same pure flow. Text and voice reuse `walkaround.ts` with read-only cached VIN facts through `walkaround.server.ts`. Ordinary OTD, source and handoff questions retain their existing paths. Choosing another car resets tour progress, not shopper needs. Jumping directly to the final stop does not falsely claim all prior stops were completed.

Feature → benefit → confirmation is personalized to customer-stated family/work/cargo/towing use. Short numeric answers are interpreted only in the context of the exact preceding seating/loaded-weight/payload question; dollar prices are never trailer weights. Explicitly revised dry/loaded weights are respected. A confirmed mismatch stops pitching the scanned vehicle, considers only supplied authorized filtered same-store inventory, excludes unknown seating from seating matches, and labels missing towing ratings as needing verification. A failed alternative-token authorization now fails closed rather than continuing with another dealer's public facts.

The guided photo area uses the original approved gallery only for the original token. A different selected token can use only its matching active approved cover; missing or failed photos never borrow another car's image. No image recognition, view classification or physical inspection is implied. Current transcript download, canonical public price, Texas subtotal, languages, voice/persona, interruption/media lifecycle, contact opt-in and public QR tokens remain intact.

## Exactly what came from Academy

Platform initially had a **titles-and-links index only**, `src/lib/academy/catalog.json`, source snapshot `a0fc8f54`; it did not contain full lesson bodies or learner progress. This turn checked out the user's Academy **read-only** at tool-reported commit **0a7c8b0e** and inspected actual lesson content. No Academy files, learners, quiz answers, enrollments or progress records were modified or fetched.

| Academy source | Verified lesson teaching applied here |
| --- | --- |
| `src/lib/academy-sales.ts:4–9`, lesson 1 | Earn trust/permission; don't lead with credit or affordability assumptions. |
| Same file `:10–15`, lesson 2 | Discovery funnel, one question at a time; use/passengers/cargo/must-haves; loaded trailer weight, never horsepower alone. |
| Same file `:16–20`, lesson 3 | **“Use feature → benefit → confirmation”**; actual unit/documentation over model-level guesses; suitable options and honest trade-offs; condition/history without overstating reports. |
| Same file `:22–27`, lesson 4 | Parked fit checks, safe demonstration; return to selection if a must-have fails. |
| Same file `:28–32`, lesson 5 | Listen/clarify objections; compare verified vehicles and written terms, not invented competitor costs. |
| Same file `:34–39`, lesson 6 | Recap fit and unresolved concerns, optional useful next step, permission for contact; no false urgency. |
| `src/lib/academy-specialty.ts:21–25`, lesson 3, **“Towing safety: the conversation you must get right”** | Actual tow vehicle/package and manufacturer ratings; distinguish towing capacity, payload, tongue/pin weight and GCWR; loaded vs dry trailer weight; technician setup. |
| `src/lib/academy-manager.ts:81–85`, **“Deeper sales coaching: the road to the sale”** | Greeting → discovery → vehicle selection → presentation/walkaround → test drive → subsequent dealership-controlled sale stages. This app does not complete desk/F&I stages autonomously. |

Training links remain [Sales process](https://dealeriqacademy.co/academy/sales-process) and [Specialty dealers](https://dealeriqacademy.co/academy/specialty-dealers). Links were derived from the existing Academy base/module registry; no Academy login/SSO or learner progress is claimed. The seven customer stops and EN/ES presentation are this implementation, **not an Academy-certified or verbatim seven-stop syllabus**. The specialty lesson's illustrative trailer/truck numbers were not applied to a real vehicle.

The Silverado's conditional manufacturer towing chart, VIN evidence and Texas tax math come from the prior independent manufacturer/Comptroller work, **not Academy**; see `silverado-transcript-towing-otd-2026-11-21.md`. Training supplies reasoning/verification practice, not this truck's axle, bed, payload, tow-package rating or condition.

## Verification

- **272 tests passed, 36 files**: full D.A.I.V.E. tests plus Academy catalog, canonical deal math, public vehicle view, speaker and live-media lifecycle.
- New pure/integration fixtures cover discovery plus all seven stops, shared actual text/live delegated handlers and transcript append, optional-equipment rejection, verified-seat mismatch and unknown-seat exclusion, no invented condition/booking, natural loaded-weight/payload answers, dollar-vs-weight separation, ES navigation, stop/reset and wrong-store selection failure.
- **Actual normal path** `/v/478afec8180147ba` exercised by client navigation from a temporary fixture link, with **every resolver/chat request intercepted** before the server. No real QR scan or chat was created. Temporary route removed before save.
- Phone **390×844**, desktop **1280×1800**: completed tour in text and mocked WebRTC voice, interrupted it for OTD and resumed at the same stop, preserved $26,998 and $28,685.38 Texas subtotal, downloaded current transcript (**3,988 text / 4,165 voice bytes**).
- A separate scan-free read of `qrVehicleDetails` returned the existing public Silverado stock **199745**, retail **$26,998**, **one approved photo**. That genuine photo loaded in the normal route's guided gallery with **naturalWidth 1,200** on phone and desktop. The fixture conversation facts were synthetic; the photograph itself was the existing approved inventory image.
- **320×850** failed-image fixture displayed the existing honest gallery fallback, no replacement photo. All five browser cases: no horizontal overflow, page errors or unexpected server requests; zero mic requests before Start, none for text, one mocked request per voice case. Screenshots inspected.
- Automated build log: **build OK**; no known unresolved errors at completion.

## Limits and release state

No paid model/voice call, provider/credential change, production chat/lead/message, inventory mutation, schema migration, role grant, QR mapping change or publication. Guided text itself is deterministic and makes no paid generation call. Real voice streaming continues under the existing public authorization, concurrency, spend and turn caps; hardware playback/barge-in, actual pronunciation and published runtime were **not** exercised. Same-store alternative selection was tested with supplied non-production fixtures and fail-closed handler checks, not a real shopper or lead. Different-token photo safety is code-guarded; the live approved-photo browser test used the original Silverado.

Exact Silverado axle/bed/tow-package/label and condition remain unknown; full OTD still needs approved fees and registration details. Owner remains **ASSIGNED** from the previous verified owner check; no access changes were made. Other recorded role-remediation gaps were outside this request and untouched.

Publication is required to make this available live. The branch already contains other unpublished work; **do not publish the entire branch as a scoped walkaround release** without review.

Normal live QR (opening it records a scan): https://newlook.dealeriq.co/v/478afec8180147ba

Preview QR (opening it normally records a scan): https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/478afec8180147ba

## Files

Added `src/lib/dave/walkaround.ts`, `walkaround.server.ts`, two focused walkaround test files, `src/components/dave/WalkaroundPanel.tsx`, and this report. Updated `PublicVehicleChat.tsx`, `VehicleQrShowcase.tsx`, `vehicle-chat.functions.ts`, `live-relay.server.ts`, `sales-brain.ts`, module architecture notes and `roadmap.md`. No new Academy integration, media assets, public route, external provider or database structure survives the temporary fixture.