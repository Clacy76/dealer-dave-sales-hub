# VIN scanner repair — November 17, 2026

## Root cause and scope
The live scanners use ZXing barcode decoding, not OCR of the printed VIN characters. Pointing them at the windshield VIN letters cannot produce a result. Previously this distinction was unclear, the auction VIN step required Scan → Scan door-jamb barcode, both scanners lacked a no-result timeout/retry state, and Take Dave's separate scanner could deliver duplicate results because its success callback did not latch cancellation. Its default reader also had no explicit VIN barcode hints and the shopping parser rejected common prefixed VIN payloads.

There is no evidence identifying the user's particular phone/browser or whether permission was denied; no specific hardware defect is claimed. Real barcode decoding succeeds in the simulated camera check below.

## Entry points
- `/take-dave`, Scan tab → CarScanner → existing shopping VIN lookup.
- `/take-dave`, Inspect and Trade tabs → InspectCar / TradeInCamera → VinStep.
- `/d/<authorized-dealership-id>/inspect?mode=auction`, normal inspections and staff trade walkarounds → shared VinStep → existing confirmed VIN lookup.
- The installed PWA uses these same routes/components; no native camera implementation exists.

## Changed files
- `src/components/consumer/CarScanner.tsx`: one Start Scan action, starting/active statuses, rear-camera continuous detection, uncropped preview, framing instructions, permission/API/secure-context errors, 15-second startup and 30-second no-barcode deadlines, retry/stop/manual controls, track-ended handling, duplicate latch and cleanup on success/stop/retry/unmount/backgrounding.
- `src/lib/consumer/barcode-reader.ts`: shared lazy ZXing reader with Code39, Code128, Data Matrix, QR and PDF417 hints; no native BarcodeDetector dependency.
- `src/components/consumer/VinStep.tsx`: reuse shared scanner, one-step Start Scan, retained barcode photo/dash-photo OCR/voice/manual paths and explicit confirmation before lookup.
- `src/routes/take-dave.tsx`: shared click-start scanner; normalization before existing lookup, no new persistence or account system.
- `src/components/consumer/CarScanner.test.tsx`: activation, lifecycle, unsupported API, permission retry, startup/detection expiry, invalid barcode filtering, prefixed VIN, duplicate guard, manual cancel and pagehide regressions.
- `src/lib/consumer/AGENTS.md`, `roadmap.md`: workflow rule and scoped status.

## Verification actually performed
- Focused tests: `bunx vitest run src/components/consumer/CarScanner.test.tsx src/lib/consumer/vin.test.ts src/lib/consumer/shopping.test.ts`: **43/43 PASS, exit 0** (14 scanner, 10 VIN, 19 shopping).
- Automatic production-build log after code/tests: **build OK**, latest entry `2026-11-17T22:51:31Z`; no manual build/typecheck run (the preview harness owns builds), no independent numeric build exit code captured.
- Mobile Chromium viewport 390×844, real ZXing decoder, fake camera playing a generated **Code128** VIN video: captured `1HGCM82633A004352`; existing live NHTSA lookup returned **2003 Honda Accord EX-V6**.
- Take Dave: permission denial → actionable message → Retry → actual canvas camera stream and continuous Scanning → 30-second no-result feedback; camera tracks confirmed ended. Manual VIN lookup returned the same known vehicle.
- Signed-in owner, uniquely resolved QA Synthetic dealership, auction screen: Start Scan → real Code128 capture → VIN displayed → explicit user confirmation → NHTSA vehicle card; existing barcode-photo decoder also read the Code128 image, and manual fallback decoded successfully. Stopped before start-photos/save, so no inspection/customer records were written.
- Screenshot inspection confirmed mobile preview/framing, timeout/retry controls, captured VIN field and auction decoded vehicle card. Browser script exit **0**, no page errors.

## Limits and release status
Physical-phone camera focus/glare, iOS Safari permission behavior, real PWA installation and OEM cameras are **UNVERIFIED**; browser viewport simulation is not hardware certification. Barcode photo was exercised; AI dash-photo OCR and dictation were preserved but not invoked (no provider processing required for this repair). No new roles/permissions/providers, no real record changes, no notifications and no publishing. Existing owner authorization was used for QA; no owner grants were changed. The public production link `https://newlook.dealeriq.co/take-dave` remains unchanged until approved publication; the repaired preview is `https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/take-dave`.
