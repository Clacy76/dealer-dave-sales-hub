# Customer QR photo and speech regression check — November 19, 2026

## Result
**Working in preview:** shared inventory selection now displays the selected vehicle's existing approved photo, and failed images show the honest `Photo unavailable` fallback instead of an empty rectangle.

**Blocked / not changed:** no speech-speed adjustment was made. The exact Volkswagen showroom is text-only, and the adjacent realtime provider's current generated contract does not support a numeric speed field. Changing an unrelated TTS setting would not fix this entry, and inventing a realtime parameter or adding voice would exceed the requested narrow correction.

## Exact entry and live facts
- Both hosted and preview `/g/7bd96accc2b58761d213940d0c0f29ac` redirect to `/talk/7bd96accc2b58761d213940d0c0f29ac`, displaying the Richardson navy/white welcome and correct dealership identity.
- Preview Start chat uses `DealerQrChat`, with text messages and `ShoppingPanel`; selection stays in that page, not a navigation to `/v`. `ShoppingPanel` is also used by `PublicVehicleChat` and salesperson-card shopping, so the presentation repair covers those adjacent entry points without changing access checks.
- Current exact-store database read: **0 vehicle records, 0 vehicle photo records, 0 active/public vehicles, and no feed-source rows**. Showroom settings remain enabled and `test_only=false`. Mobile and desktop preview show zero matches. This establishes no upstream photos *in Platform*, not that the dealership's external provider has no photos; external inventory/provider content was not fetched or modified.
- No real no-photo available vehicle could be found in the current public inventory queried. Volkswagen's empty state is real; missing-photo selection behavior was tested with null data in tests and with a deliberately failed image request in the browser, clearly not a live missing-photo unit.

## Photo cause and repair
`shoppingInventory` already signs approved private-bucket photos after verifying chat/dealer/public-vehicle scope, and returns `active.photo`. Before the fix, `ShoppingPanel` rendered only the active title and price-derived budget, **never the active photo**. Its card error handler also hid a failed image without replacing it.

Added a small shared renderer and the active photo beneath the selected vehicle heading. It uses only the returned signed URL, clears failure state when identity/link changes, preserves the full image, and falls back without stock/synthetic replacements. No changes to database, photo approval, storage access, inventory feeds, records, mappings, or customer submissions.

## Speech trace and verification limits
- Exact `/talk` showroom: no audio element, speaker hook, microphone hook or voice-start control. No slow cadence or first-response latency could therefore be reproduced there.
- Adjacent `/v` customer chat: live voice uses GPT Live, `meridian`, through `live-relay.server.ts`; its current generated `GatewayLiveAudioOutput` / provider output contract exposes `voice` only, not `speed`. Temporary schema generation in `/tmp` confirmed this without inference. Transport, voice/persona and interruptions remain unchanged.
- Adjacent synthesized fallback: Gemini TTS through `useDaveSpeaker`, selected voice/tone, HTML audio `playbackRate=settings.speed` with pitch preservation; browser fallback uses utterance rate. Default remains **Puck / jovial / 1.05**, saved preferences retained. These controls do not govern live WebRTC speech or the text-only showroom.
- No paid speech/model calls, representative audio, microphone capture or cadence listening test ran. No latency improvement or audible verification is claimed. A screenshot/URL of the actual speaking screen is needed to resolve the remaining voice report; if it is the realtime path, a supported provider speed control is also required under this request's constraint.

## Tests actually run
- **40 tests passed**, six files: shopping-photo lifecycle (3), live microphone ownership/cleanup (2), voice defaults/chunking (3), voice phases (5), shopping rules (17), public vehicle disclosure/photo visibility (10).
- Real approved HiLine `2018 Jaguar XE 25t Prestige`, stock **P37654**: 12 inventory card photos loaded at `naturalWidth=1200`; clicked `Talk about this one`, and selected image decoded at **1200 × 796** on **390 × 844** and **1280 × 1800** preview viewports, with no horizontal overflow or page errors.
- Only the paid `qrChatTurn` response was replaced in that browser check; session creation, inventory search, selection token, authorization and photo signing/loading were real. No AI-generated reply or persisted selection transcript was verified. Initial verification-stub serialization errors were corrected in the temporary script, not application code; final runs had no page errors.
- Deliberately blocked selected image request: fallback visible and zero image elements in selected-photo area at both sizes; screenshots inspected. Null-photo identity switching and refreshed signed-link recovery also covered by tests.
- Exact Volkswagen mobile/desktop Start chat: zero inventory cards/photos/voice controls; welcome and chat screenshots inspected. Hosted check inspected welcome/redirect only, without starting a hosted conversation.
- Latest automatic build log: **build OK**, no unresolved build error.

## Access and deployment
Curtis's previously verified store owner is **ASSIGNED, unchanged**; no grants/recovery/administrator controls changed or newly tested. No customer contact, team alerts, billing changes, feed activation, private asset publication, or production publishing.

This photo repair is **preview-only** and needs reviewed deployment. The live welcome already showed the latest first-person copy during the hosted check, superseding earlier notes that the welcome copy itself still required publication. Publication status of other accumulated branch commits was not established; this branch contains prior unrelated work and must not be published wholesale for this fix.

- Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/g/7bd96accc2b58761d213940d0c0f29ac
- Live entry: https://newlook.dealeriq.co/g/7bd96accc2b58761d213940d0c0f29ac
- Live destination: https://newlook.dealeriq.co/talk/7bd96accc2b58761d213940d0c0f29ac