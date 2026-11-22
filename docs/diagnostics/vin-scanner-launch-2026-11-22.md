# VIN scanner and D.A.I.V.E. launch checklist — November 22, 2026

## Scanner result

**Reproduced and fixed in preview.** A real Code 39 door-label fixture returned `1HGCM82633A004352S`: the 17-character VIN plus the format's Modulo-43 checksum `S`. `vinFromScan` rejected the 18-character payload, so the camera remained active and never reached decoding.

The narrow fix recognizes a trailing Code 39 checksum only when it matches the first 17 characters and those characters independently pass existing VIN validation. It also handles the existing optional door-label `I`/`X` prefix. A wrong trailing `T` remains rejected. No camera permissions, tenant rules, persistence, manual VIN rules or NHTSA endpoint restrictions changed.

Production has **not** been published with this fix. The live site can still exhibit the Code 39 checksum failure until a reviewed release.

## Entry-point trace and actual fixture evidence

All normal scanner entries converge on `CarScanner` and `vinFromScan`; Take D.A.I.V.E. Scan uses `decodeVin`, while shared `VinStep` inspection/trade captures use `decodeVehicleVin`.

| Entry | Capture/decode evidence after fix | Stopped before |
| --- | --- | --- |
| `/take-dave` → Scan | Code 128 and Code 39 canvas camera streams at 390×844; Code 39 also at 1280×1800. Real ZXing capture emitted `1HGCM82633A004352`, camera tracks ended, server decode returned HTTP 200 and the next screen showed `2003 HONDA Accord`, trim `EX-V6`. | Confirm details & save car |
| `/take-dave` → Inspect → Start inspection | Code 39 live camera at 390×844 reached Check VIN → explicit comparison confirmation → `2003 Honda Accord EX-V6`. | Looks right — start photos |
| `/take-dave` → Inspect → Barcode photo | The same Code 39 image that failed before the fix now produced the 17-character VIN and decoded Honda card. | Looks right — start photos |
| `/take-dave` → Trade → Start walkaround | Code 39 live camera at 390×844 reached confirmation and decoded Honda card. | Looks right — start the walkaround |
| `/d/{dealershipId}/inspect` | Curtis's authorized HiLine owner session, normal Inspect Vehicle, Code 39 live camera at 1280×1800 automatically decoded the Honda card. | Looks right — start photos / dealer save |
| `/d/{dealershipId}/inspect?mode=auction` | Same authorized session and real decoder reached the Honda card. | Looks right — start photos / dealer save |
| `/d/{dealershipId}/trade-ins` → Start a trade walkaround | Code 39 live camera reached confirmation and decoded Honda card. | Looks right — start the walkaround / filing |

`vehicleId` and `tradeInId` inspection variants use the same `InspectCar`/`VinStep` path with automatic draft creation; no separate scanner implementation exists. Consultant navigation links to the same authorized dealer routes. The installed app is the same web application, not a separate native scanner.

## Fallback and regression checks

- Camera denied: actionable permission message; manual VIN and photo choices remained visible. Typing `1HGCM82633A004352` then Decode reached Confirm vehicle details through real NHTSA lookup.
- Unsupported camera API: clear HTTPS/browser message with manual/photo fallbacks.
- Camera busy/open failure (`NotReadableError`): clear close-other-apps/retry message with manual/photo fallbacks.
- Existing automated tests also cover secure-context denial, no camera, 15-second startup expiry, 30-second no-barcode expiry, retry, invalid barcode filtering, duplicate suppression, track/decoder cleanup, backgrounding and stale decode responses.
- Final focused run: **60/60 tests passed in 6 files**, including the new matching/wrong Code 39 checksum tests and actual `CarScanner` callback regression.
- Automatic preview build: **build OK at 2026-11-22T14:53:04Z** after the scanner changes. `git diff --check` passed.
- Browser checks reported **zero page errors** and camera tracks ended after successful captures. Screenshots were inspected at phone and desktop sizes.

No inspection, trade, inventory, customer, chat or lead record was saved. Consumer drafts remained in isolated browser contexts; staff final save/start buttons were not clicked.

### Automatic staff-shell alert request disclosure

The first two authenticated staff page loads each allowed the existing shell's routine `alerts_sweep` RPC before it was intercepted in the final normal-inspection pass. That existing function can create due follow-up or unclaimed-handoff notifications. A read-only query for those notification kinds at/after `2026-11-22T14:53:00Z` for HiLine returned **zero rows**, so the observed sweeps generated no such notifications. No scanner-related backend write occurred; this automatic call is disclosed rather than claiming there were no backend requests.

## Remaining scanner launch gates

- [ ] Test a physical iPhone/iOS Safari and Android/Chrome device with real door-label Code 39 and Code 128 labels, autofocus, glare, rotation and permission recovery. Canvas MediaStreams prove real decoder/frame handling, not handset certification.
- [ ] Test the installed app on those devices; no native app/store binary exists.
- [ ] Exercise printed-dash OCR and VIN dictation on hardware if those optional paths are launch requirements. They were preserved, not invoked here; no paid OCR/AI call was made.
- [ ] Publish only after reviewing the accumulated branch. This scanner patch is preview-only and publication was not performed.
- NHTSA availability remains an external dependency. Offline/unavailable lookup retains editable manual vehicle details; VIN specifications do not establish installed options or condition.

## Factual D.A.I.V.E. capability matrix (read-only)

**Proven/existing** below means an actual route, handler, authorized read or earlier observed session has evidence; it does not silently mean the newest branch is published. **Preview-only** means fixtures/mocks or unpublished changes. **Blocked** names a missing prerequisite rather than a UI promise.

| Area | Proven / existing evidence | Preview-only or not live-proven | Blocked / launch gap |
| --- | --- | --- | --- |
| Public text chat | Vehicle and showroom persistence paths exist; saved completed turns were observed. Actual text handlers returned direct configuration-conditional towing answers before Academy discovery on Nov 21. | Verified welcomes, normalized greetings, guided walkaround, transcript/OTD refinements and direct-question ordering are unpublished. No new production chat was started in this audit. | Current preview deliberately denies new QR chat until verified account-bound session protection exists. Legacy anonymous RPC readiness is not proof of safe verified launch. |
| Public voice | Existing vehicle live relay and synthesized/browser fallback are implemented; actual delegated handlers share deterministic guidance. | HiLine sequential browser recognition → complete text → device speech was tested with mocked recognition/audio. EN/ES live payload wiring and mocked voice tour are unpublished. | Scout-equivalent showroom realtime is blocked by credential, lease/concurrency, spend, revalidation, transport and speech-grounding prerequisites. Audible iOS/Android playback, recognition accuracy, pronunciation and paid sessions remain unverified; current verified gate also denies new voice sessions. |
| Inventory and vehicle facts | Authorized same-dealer public inventory and approved-photo reads were previously observed; Silverado retail `$26,998` and its approved 1,200px photo were verified without changing feed defaults. | Selected-detail/gallery/walkaround and mismatch-alternative improvements are preview-only. | `LIVE_FEED_INGESTION_ENABLED=false`; no feed activation occurred. Richardson had zero Platform vehicles/photos/feeds on Nov 19. Exact options, condition and towing configuration are not inferred from a VIN/photo. |
| QR identity verification | Existing confirmed-email identity helpers and returning-session restoration are present; route forms were exercised with mocked OTP/resolver responses. | Branded welcomes, application fail-closed admission and safe verified return are preview-only. No production verification email was sent here. | `QR_VERIFIED_CONTRACT_READY=false`. Atomic account/dealer/vehicle/sign session binding, direct-RPC owner checks, legacy-secret compatibility and account-bound voice credentials require isolated validation. Scan → verify → Talk is therefore not launch-ready. |
| My Chats and transcript delivery | Existing account-linked vehicle rows are read under caller RLS; empty/populated safe-return and local download were tested with fixtures. | Empty/populated Back to vehicle/dealership, current transcript download/share and manual verified-email link are preview/mocked evidence. | New verified chats cannot appear until safe start exists. `COMPLETION_EMAIL_READY=false`; no durable completion adapter/trigger or real delivery proof exists. Older anonymous sessions are not auto-claimed. |
| Actual handoffs | Existing consented submission and `claim_handoff` routing remain the authorized path; no permission rules were relaxed. | Needs-handoff inbox, transcript/vehicle deep links and reassignment-aware mapping/alert preparation were tested with fixtures/mocks only. | No real customer handoff was executed in this audit. Current preview's new QR chat is gated; canonical verified-contact mapping and once-per-engagement alert persistence have no production adapter. No device push is claimed. |
| Salesperson views | On Nov 21 Curtis's authenticated account listed 69 authorized saved sessions and opened the retained unlinked Silverado transcript without exposing its body in the report. | Prominent active sessions, stable sidebar, 5-second completed-turn polling, source/mode badges and transcript deep links are preview-only; lower-role behavior was model-tested, not exercised with another live account. | No background/raw-audio viewer, universal transcript access or consumer-app dealer thread exists. Historic vehicle timestamps/per-turn modes remain incomplete; live lower-role and multi-staff checks remain open. |
| VIN scanning | Code 128 already worked; Code 39 checksum failure is now fixed and verified across all consumer/staff entries listed above. | This fix exists only in the current preview branch. | Physical iOS/Android and installed-app camera tests plus reviewed publication remain. |

## Release status

No deployment, publication, production schema change, feed/provider change, customer message, paid AI/voice call or new handoff was performed. Owner access remained **ASSIGNED and unchanged**; Curtis's existing authorized session was used only for staff preview verification. The published application and accumulated unrelated branch changes were not released.
