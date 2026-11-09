# Honda spotlight photo fix — November 9

## Root cause verified
The only 2021 Honda Accord EX-L record is CSV fixture stock **T100**, VIN ending **004352**, in **QA Synthetic Motors (test data)**. Its fixture CSV contains no photograph fields. Two associated private JPEGs exist, one marked approved. Signed-in inventory requests returned **HTTP 200**, 400×300, about 2.5KB each. They are solid-color test swatches, not Honda photographs. The dashboard's blank-looking area was a loaded swatch, not a CORS, signed-URL expiry or object-fit failure. Approval alone did not establish actual image provenance. No real Honda photo was verified.

## Changes
- `src/lib/inventory/spotlight-photo.ts`: requires exact dealer/vehicle path, approval and non-sample caption; known test-data/synthetic dealerships never supply fixture images as customer vehicle photos.
- `src/components/inventory/SpotlightPhoto.tsx`: stable aspect ratio, exact-image object-contain, loading state, re-sign before one-hour expiry, one automatic failure refresh then bounded unavailable/retry state; no unrelated showroom or vehicle substitution.
- `src/components/home/VehicleSpotlight.tsx`: retains inquiry-specific selection, checks photo query failures, separates vehicle facts from signed URL lifetime, uses honest Photo unavailable placeholder with TEST label.
- `src/components/crm/Spotlight.tsx`: same photo policy, dealership-specific vehicle query/cache and shared recovery component.
- Tests: `src/lib/inventory/spotlight-photo.test.ts`, `src/components/inventory/SpotlightPhoto.test.tsx`; local component architecture rule in `src/components/inventory/AGENTS.md`.

## Verified
**273 tests pass**, including 8 exact-photo/recovery tests. Actual owner-selected Honda preview now shows Photo unavailable / TEST inventory, correct 2021 Honda title and stock, zero substituted images. Customer selection changed without stale photo carryover. Desktop and 390×844 Day/Night screenshots visually inspected; no overflow. Compilation OK. No data/storage approval changes, security-gate changes, publication or other-project edits.

## Required source
To display an actual vehicle photograph, supply rights-cleared photographs of the exact real inventory VIN/stock and upload them to that vehicle through inventory photo management, with review/approval. CSV/feed photo import mapping is not implemented; fixture stock T100 must not be presented as real inventory or repaired with a random Accord photo. Test-dealership photo suppression is conservative because existing records lack a dedicated test-provenance flag; real dealer photos are unaffected by this name-based test designation.