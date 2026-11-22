# VIN specifications — November 22, 2026

## Delivered in preview
- Normal Take D.A.I.V.E. `/take-dave` Scan and Inspect and staff `/d/{dealershipId}/inspect` use a shared structured specification card after VIN decode. Available vPIC drivetrain, transmission, speeds, cylinders, displacement, horsepower, seats/rows, body, wheelbase, weight class, assembly and reported safety fields retain units/source. Missing values are absent, not fabricated.
- Dash-plate OCR capture and user review remain; a targeted mocked OCR test verifies candidate→confirmation→decode→specifications handed to the next screen. Final review remains editable; replacement decode clears stale trim/engine/specs.
- Personal shopping and inspection follow-up handlers re-read the fixed public vPIC endpoint, bound response size/time, and reject a mismatched reviewed VIN/year/make/model. Browser badges do not authorize assertions. Same text answers feed existing device speech.
- Existing public QR text and live delegated question paths use the same deterministic sourced specification answer after their existing session/selected-vehicle authorization. Towing/OTD precedence remains intact. Existing intel prompts receive separately labeled OEM configuration references. No public gate was opened and no anonymous bypass was added.

## Actual source coverage
1. GM Customer Care and Aftersales TechLink, Mid-August 2018:
   https://gm-techlink.com/wp-content/uploads/2018/09/GM_TechLink_16_Mid-August_2018.pdf
   Reviewed all-new 2019 Silverado 1500 L84 5.3L V8: **355 hp, 383 lb-ft**; L87 6.2L V8: **420 hp, 460 lb-ft**. Match requires correct model/1500 series and compatible decoded engine/displacement/cylinders. Ambiguous engines retain separately labeled conditional references. LD/2500/conflicting engines excluded.
2. Volkswagen 2025 US Jetta Technical Specifications:
   https://media.vw.com/assets/documents/original/17907-2025JettaTechnicalSpecs.pdf
3. Volkswagen 2026 US Jetta Technical Specifications:
   https://media.vw.com/assets/applications/original/19975-2026-jetta-technical-specs-final-updated-fuel-tank.pdf
   Matching non-GLI 1.5T references: **158 hp, 184 lb-ft**, FWD, eight-speed automatic, five seats, 94.7 cu ft passenger volume, 14.1 cu ft trunk, 105.7-inch wheelbase. Fuel tank **13.2 US gal (2025)** versus **12.8 US gal (2026)**. Unsupported years/GLI/conflicting engine excluded. This is coverage for matching VIN reviews, not a claim Richardson stocks such a car.

No OEM subscription/build-sheet integration was invented. These documents establish model/configuration references, never installed optional packages. Exact towing/payload remain unverified. Chevrolet owner-manual fetch timed out; no rating was added from it.

## Verification performed
- **189 tests passed, 27 files**: consumer/scanner/OCR review, stale decode, ambiguous/conflicting configuration, VW year-specific values, unavailable/oversized/redirected provider, identity substitution, Spanish provenance, QR admission regressions, existing towing/OTD/walkaround routing, actual mocked text/live handlers.
- Real read-only Silverado VIN `3GCUYEED9KG199745` decode in Chromium: 2019 Chevrolet Silverado RST, series 1500, L84 5.3L eight-cylinder, four-wheel drive, automatic eight-speed, six seats. Structured horsepower absent from vPIC; displayed GM **355 hp / 383 lb-ft** as configuration reference, not VIN build proof.
- Authorized Curtis staff HiLine normal Inspect screen rendered this same report without clicking final continuation/save.
- Normal consumer Scan and Inspect desktop rendered report; 390px phone Scan had no horizontal overflow. Device-only shortlist save→Ask D.A.I.V.E.→“How much horsepower and torque?” returned **355 hp / 383 lb-ft** with GM source and uncertainty, via the actual authenticated handler; no paid AI invocation needed. No page errors on the successful real flow.
- Richardson staff normal Inspect, 390px: synthetic intercepted Jetta decode rendered **158 hp / 184 lb-ft / 13.2 US gal** and official source; no dealership record created/saved. Initial fixture failures were response-serialization/endpoint-marker mistakes, corrected before the successful run; not passed app tests.
- Mocked public vehicle QR text and live delegation returned identical sourced horsepower and persisted only to mocked RPC; selected-car denial prevented spec retrieval and append.
- Latest automatic preview build was OK; no unresolved build errors observed. Source diff whitespace check passed.

## Scope and remaining limitations
- Preview only; neither published nor production records/emails/alerts changed. No paid AI/OCR/voice calls or subscription enabled. Existing owner ASSIGNED session used read-only; authority and MFA unchanged, recovery/admin-management controls not modified.
- No exact OEM VIN window sticker, axle/bed/cab/tow package verification. No general maximum towing claimed as exact capability.
- Volkswagen coverage is only 2025/2026 non-GLI Jetta; other VW models require reviewed official documents. No live Richardson vehicle/feed claimed.
- Physical iOS/Android camera/OCR/audio, realtime spoken delivery and installed-app behavior remain unverified. Public QR verified-session backend readiness is still blocked, so live customer text/voice start was not exercised.
- Separate saved auction-partner endpoint remains unchanged; its own context does not yet refresh this sourced catalog. Normal shared inspection follow-up and personal shopping do.
- Browser vPIC refresh adds up to eight seconds on an unavailable lookup; device decode cache remains public-spec-only. No cloud migration or new persistence introduced.
- Existing unrelated unpublished branch changes remain; whole-branch publication is not a scoped release.

## Exact preview links
- Consumer: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/take-dave
- HiLine staff Inspect: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/inspect
- Richardson staff Inspect: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/9a8a1f4c-9214-4462-a0f4-74ce194f03f6/inspect
