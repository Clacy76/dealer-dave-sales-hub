# Silverado QR: transcript, towing, and OTD — November 21, 2026

## Status and exact vehicle

Preview implementation only; no publication, scan, paid AI/voice request, production session, sales message, lead or inventory mutation in this turn. Hi Line Motors stock **199745**, VIN **3GCUYEED9KG199745**, public vehicle token **478afec8180147ba**, retail **$26,998**. Existing public display authorization is retained. Curtis's own signed-in session confirmed an existing same-dealer **owner** membership; owner ASSIGNED, not newly granted. No admin/MFA/tenant controls changed.

Live URL: https://newlook.dealeriq.co/v/478afec8180147ba

Preview URL: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/478afec8180147ba

Opening either normal QR route records a scan; browser verification instead used a temporary synthetic route rendering the same VehicleQrShowcase/PublicVehicleChat components. That route was removed before completion. Prior unpublished branch work remains; publishing the whole branch is not authorized.

## 1. Download transcript and persisted-test retrieval

PublicVehicleChat previously had no download action. A full-width **Download transcript** button now appears after a customer message followed by a D.A.I.V.E. reply. It generates UTF-8 plain text synchronously from the current visible customer/assistant messages, including the visible voice transcript. No staff/system roles, fetched historical sessions, secrets or hidden data are included. It does not download an audio recording. Spanish has a localized action and shopper label. Touch devices with file-sharing support use the share sheet; cancellation stops, unsupported sharing falls back to browser download, and object URLs are retained for 30 seconds.

Metadata-only database read confirmed Curtis's test persists: row **ec1b268d-6f49-4c11-9d9e-850f3bcb70aa**, created **2026-11-21 18:09:43 UTC**, **3 exchanges**, **7 saved transcript messages**, **1 live session**. No transcript body was read or recovered. Its `conversation_id` is null and no shopper account is linked.

Existing authorization: `vehicle_chats` SELECT is available to authenticated same-dealer members through `is_member`, or the linked shopper through `consumer_user_id`; anonymous chat RPC access requires its hashed per-chat secret. For authorized backend inspection, the exact row is in **Backend → Database → vehicle_chats**, filtered by the row ID above and the verified Hi Line dealer. Administrative Backend access is separate from ordinary dealership workspace membership; this turn did not prove every dealer owner has editor Backend access.

There is **no existing staff UI for all unsubmitted vehicle chat sessions**. CRM → Conversations opens a transcript only after the existing affirmative handoff creates its CRM thread; this test has no thread to deep-link. `/my-chats` shows verified account-linked shopper chats, so this unlinked test is absent there. The new button exports the currently visible session, not a previous session after reload. No private-data recovery or new admin viewer was added.

## 2. Towing cause, evidence, and result

Text and live voice both previously relied on the model-year intel prompt plus a guard that often replaced a numerical towing answer with a generic staff deferral. Model-year specs do not verify a VIN's installed package, axle or bed. Cached NHTSA/VIN evidence for this truck identifies **5.3L L84 V8, Crew Cab, 4WD, eight-speed**; axle ratio, bed length and fitted trailering package remain unverified. No exact VIN towing rating is asserted.

Shared deterministic guidance now runs in both entry modes after existing chat-secret, tenant and selected-vehicle checks. It states what is known, offers a explicitly conditional manufacturer chart comparison, and asks for the conventional trailer rating on the driver-door trailering label. When the shopper cannot provide it, it asks trailer fully loaded weight instead of repeatedly asking the same unavailable label. This does not confirm a towing match.

Manufacturer-authored 2019 chart, applicable **conditional** 5.3L/eight-speed Crew Cab 4x4 examples:

- **3.23 axle:** 9,600 lb.
- **3.42 axle AND Max Trailering:** 11,400 lb short box; 11,300 lb standard box.
- These are configuration examples, **not this truck's confirmed rating**. The 12,200 lb model maximum belongs to a different engine/cab configuration and is not used.

Sources:

- [Official Chevrolet 2019 Silverado owner's manual](https://www.chevrolet.com/ownercenter/content/dam/gmownercenter/gmna/dynamic/manuals/2019/Chevrolet/silverado-1500/2019-chevrolet-silverado-1500-owners-manual.pdf), printed pages 283–285: driver-side pillar trailering label, weight limits, passenger/cargo impact.
- [Manufacturer-authored 2019 trailering chart, third-party archived copy](https://fifthwheelst.com/documents/silverado/2019-chevrolet-trailering-guide.pdf): identified honestly as archived, not an official-hosted VIN build record.
- [NHTSA VIN decode](https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/3GCUYEED9KG199745?format=json&modelyear=2019).

## 3. OTD cause, evidence, and result

The public model was prohibited from inventing calculations and its general guard rejected new dollar amounts and percentages. The staff Deal Desk calculator existed but was not connected to public QR guidance. Read-only Hi Line `dealer_deal_settings` returned **zero rows**; absent/default-zero fee values are not an approved fee schedule.

Public text/live now share deterministic math using the existing `calculatePencil` only after public availability/price checks. It asks **registration ZIP and state**; Texas is never inferred from dealer address, an assistant suggestion or ZIP prefix. Latest explicitly stated jurisdiction overrides earlier state. No Texas tax calculation is offered for a stated non-Texas location.

Example for shopper-stated **Texas, ZIP 75001**, assumptions explicitly **no trade allowance, discounts, exemptions or optional products**:

| Item | Amount |
| --- | ---: |
| Public retail price | $26,998.00 |
| Texas motor vehicle sales tax, 6.25% | $1,687.38 |
| Price-plus-tax subtotal | $28,685.38 |
| Title, registration, local charges, dealer/documented fees | Unknown — not treated as free |

This is **not a complete OTD total or binding quote**. [Texas Comptroller Motor Vehicle Sales and Use Tax](https://comptroller.texas.gov/taxes/motor-vehicle/sales-use.php) supplies the state rate; no dealer fee or local registration amount is invented. The helper does not expose staff settings or promise approval. `spoken-money` converts dollars/cents to explicit EN/ES speech without changing saved canonical financial amounts; e.g. $26,998 → “twenty-six thousand nine hundred ninety-eight dollars.” Voice/persona, speed, mic controls and interruption lifecycle remain unchanged.

## Verification and limits

- 255 D.A.I.V.E./math/public-vehicle/media tests passed across 32 files, including actual text handler versus live delegated-answer parity and fail-closed selection access. Three additional share-sheet tests cover success, unsupported-share download and cancellation; initial expected fixture byte-count typo was corrected and tests rerun.
- Automated build log reports build OK; no known unresolved build errors.
- Real metadata only: exact vehicle retail and stored-session metadata; no transcript text or customer contact read.
- Synthetic **390×844 phone and 1280×1800 desktop**, normal text and mocked WebRTC voice controls: loaded current QR components, correct conditional towing and Texas subtotal, downloadable nonempty UTF-8 files (**1,499 bytes text / 1,672 bytes voice** before the final towing wording clarification), no horizontal overflow/page errors, zero unexpected server calls. No mic request before user starts; one mocked permission request for each voice case, none for text.
- Playback/provider transport was mocked. No real audible voice, pronunciation, barge-in hardware, microphone accuracy, native iOS share sheet or published runtime verification is claimed. Unit tests retain existing late-mic cleanup and shared media ownership behavior.
- The final towing clarification/state-revision changes were covered by the subsequent 255-test suite; screenshots/download sizes above precede that copy clarification. No screenshot proves live deployment.

## Changed files

- `src/components/dave/PublicVehicleChat.tsx`: current-session download control.
- `src/lib/dave/shopper-transcript.ts` and two test files: visible-turn export and phone delivery.
- `src/lib/dave/vehicle-guidance.ts`, `.server.ts`, `.test.ts`: shared conditional towing/location-gated subtotal and read-only cached VIN projection.
- `src/lib/dave/silverado-entry.test.ts`: real text/live delegated parity with synthetic services.
- `src/lib/dave/vehicle-chat.functions.ts`, `live-relay.server.ts`: authenticated/scoped guidance integration.
- `src/lib/dave/vehicle-chat-guard.ts`, `.test.ts`, `sales-brain.ts`: no ungrounded VIN towing promises; exact canonical currency.
- `src/lib/dave/spoken-money.ts`, `voice-tts.functions.ts`, `src/components/dave/useDaveSpeaker.ts`: explicit dollar/cents speech on current supported paths.
- Module `AGENTS.md`, `roadmap.md`, this report. No schema, roles, QR mapping, feed or inventory changes.

## Deployment blockers

Publication/release review is required; unrelated prior branch changes prevent treating a whole-branch publish as a scoped release. Complete truck rating needs the actual label/configuration; full OTD needs approved dealer/title/registration fees and shopper location/trade/exemption details. Historical unlinked-chat CRM retrieval remains missing, not invented. No new external credentials are needed for these preview fixes.