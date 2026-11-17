# Android VIN scanner follow-up — November 17, 2026

## Confirmed cause
The aed6c96 camera surface forced a 4:3 box while using object-contain; a portrait source was letterboxed, but its guide was positioned against the entire box rather than real image pixels. Dealer lookup also intentionally waited for the VIN confirmation click. Source inspection and live rotation fixtures additionally reproduced a ZXing limitation: a non-square portrait Code128 frame at 90 degrees timed out using its built-in luminance rotation. The shared reader now explicitly rotates the entire source canvas with swapped dimensions on first decode failure; no cropping, guide-only decode or CSS rotation is used.

## Narrow changes
- CarScanner: video metadata/source resize + ResizeObserver/window orientation/resize derive the real object-contain image rectangle. Guide occupies an inset region of that rectangle. Bounded 50dvh surface adapts to orientation, retains full camera image and reachable Stop/manual controls. Printed VIN photo stops/releases camera and opens existing capture input through VinStep.
- Shared barcode reader: full-canvas 90-degree fallback; ordinary ZXing reverse-row decoding handles 180-degree reversal. The browser matrix below verifies all four rotations, rather than assuming library support.
- Dealer InspectCar enables VinStep automatic lookup after a valid capture; shopper and trade flows retain their existing confirmation rule. Captured VIN, year/make/model and editable vehicle card appear before the final start-photos/save action. No record writes occur simply from capture/lookup.
- VinStep: generation and pending-VIN guards prevent duplicate in-flight lookup or stale lookup/photo responses applying after edits/navigation. Editing fields invalidates outstanding requests. Final confirmation remains explicit.
- Dealer PWA manifest already allows orientation `any`; Take Dave manifest's portrait lock changed to `any`. No app id/start URL/icon/service-worker changes. Installed devices may retain old orientation metadata until reinstall; no installation/hardware guarantee is claimed.

## Verification
- Focused regressions: 51/51 PASS, exit 0, five files: CarScanner lifecycle (14), VinStep auto-lookup/stale response/error retry/shopper preservation (4), real-image geometry (4), VIN rules (10), shopping rules (19).
- Automatic build log: build OK at 23:13:42 UTC after final production changes; no independent manually-run build exit code captured. Earlier test typing errors corrected; no unresolved latest build errors.
- Signed-in requesting owner, uniquely resolved QA Synthetic Motors, Dealer Inspect Vehicle, no saves or start-photos clicks.
- Actual ZXing continuous detection from canvas MediaStream of generated Code128 VIN `1HGCM82633A004352` at 0/90/180/270 degrees, each with initial Android-like portrait 412×915 and landscape 915×412: **8/8 PASS**, browser exit 0, no page errors.
- Every case changed viewport orientation with camera active while source dimensions remained unchanged; source frames were 1280×720 or 720×1280. Measured guide bounds stayed inside calculated real image pixels before and after rotation.
- Each captured VIN automatically showed the 2003 Honda Accord EX-V6 card without clicking VIN confirmation, camera tracks ended, and final save confirmation remained untouched. Initial uncached live NHTSA success supplied the vehicle; subsequent cases used the existing public-spec device cache. A final cache-cleared lookup also succeeded.
- Initial runs experienced a real transient NHTSA failure: VIN + editable fields + actionable Retry appeared. Focused failure/retry and stale-edit regressions passed. Final cache-cleared browser lookup succeeded, so final failure state was not induced by altering hosted services.
- Printed VIN photo action reached the existing photo input from the active dealer camera and released the camera; AI OCR was not invoked or billed. Existing barcode-photo support remains.

## Files
`src/components/consumer/CarScanner.tsx`, `CarScanner.test.tsx`, `VinStep.tsx`, new `VinStep.test.tsx`, `InspectCar.tsx`; `src/lib/consumer/barcode-reader.ts`, new `camera-geometry.ts`/`camera-geometry.test.ts`, `AGENTS.md`; `public/take-dave.webmanifest`; roadmap and this evidence note.

## Limitations and deployment
Android physical autofocus/glare/tilt, actual installed-app orientation updates, iPhone hardware and paid printed-plate OCR were not tested. Browser MediaStreams verify real decoder/frame handling but are not physical-camera certification. Owner session was verified for QA; owner grants, roles, auth, public QR pages and real dealer records were unchanged. No publish. Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app ; production remains https://newlook.dealeriq.co until approved publication.
