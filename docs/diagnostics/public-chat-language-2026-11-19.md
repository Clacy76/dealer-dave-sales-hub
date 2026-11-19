# Public Start chat language pass — November 19, 2026

## Findings and scope
- Exact Clay Cooley showroom QR resolves to `/talk/7bd96accc2b58761d213940d0c0f29ac`. Both preview and live welcome are English-only, even in an es-US browser. `DealerQrChat` has no language selector, recognition or spoken replies; `qrChatTurn` uses an English prompt. No separate public route or rendered control literally called “Let's Chat” was found. The adjacent vehicle page says “Let’s talk about…” and mounts `PublicVehicleChat`.
- Public vehicle `/v/$token` advertises **English and Español only**. It does not consume the staff Studio's 11-language catalog. Public salesperson-card chat is also English-only with no language selector or voice.
- Staff Studio separately lists English, Spanish, Mandarin, Cantonese, Vietnamese, Hindi, Urdu, Punjabi, Arabic, Korean and French. Its sandbox has detection/translation guards and configured enabled languages; that does **not** establish those languages on the public showroom/vehicle/card paths. Existing Studio speech labels reference the legacy ElevenLabs capability list, not the active public Gemini/live path; left untouched outside this public pass.
- EN/ES text-start already passes `lang` to `vehicle_chat_start`; installed migration history builds an EN/ES greeting retaining the exact database dealership name. Typed turns pass `lang` to the sales prompt and safety fallback. Existing deterministic service/acquisition/visit/color-pivot replies can still be English, bypassing model localization. No translation model or paid calls were added to hide that gap.
- Public text dictation already passes **en-US / es-US** into `useDictation`; synthesized replies pass the selected `settings.lang` into Gemini TTS (languageCode and prompt), and browser fallback uses the same locale. Actual recognition and audible pronunciation remain unverified.

## Clear regressions repaired
1. Manual EN/ES choice was discarded on reload and replaced by browser locale. Reproduced in preview and live: es-US browser → choose English → reload → Español. Now a device-only language preference wins; no conversation, contact, secret or role is stored with it. Reload still resets the ephemeral chat, intentionally unchanged.
2. Live startup did not receive current UI language and always appended an English opening, despite an initial Spanish session. Current selection now travels in the existing app-start context; server resolves only EN/ES after existing secret authorization, falls back to the stored session language for older clients, and uses it in session instructions, localized opening and delegated model/safety fallback. Meridian voice, persona pronunciation, paid limits, transport, interruptions and access checks remain unchanged. This is wiring verification, not audible verification.
3. Language switching could leave old speech/dictation active. It now stops existing media/recognition and uses text mode if exiting fallback voice. Picker remains locked during live/connecting/stopping and busy turns; end the call before changing language, then restart with the same authorized chat and new choice. Pending speech is invalidated by existing cleanup.
4. Localized the immediate vehicle-selection message, Spanish microphone/send accessibility labels, and AI/credit/microphone disclosure. Earlier transcripts and configured greetings are not rewritten. Dealer and vehicle names remain exact data, not translated.

## Checks actually run
- **56 tests passed**, seven files: new preference/startup rules (5), actual mocked relay EN/ES session/opening payloads (2), existing detection/translation/name protection (28), entry execution boundaries (5), shared microphone lifecycle (2), phase/interruption rules (5), public reply guards (9).
- Preview at **390×844 and 1280×1800**: English manual choice survives es-US browser reload; Spanish start sends `lang=es`; mocked Spanish reply renders; switch to English sends `lang=en` without losing existing transcript; reload keeps choice but resets chat. Exact `Hiline Motors` and `Mercedes-Benz Maybach S 600` labels survive both languages.
- Speech request check at both sizes: `daveSpeakChat` receives `settings.lang=es`; endpoint response deliberately mocked unavailable, so no premium generation or paid audio. No microphone/recognition/live paid call was started.
- Mocked start/turn/search/speech endpoints avoid all production conversation writes and inference. Public vehicle details/photos remained real read-only reads. Temporary browser request-decoder/duplicate-text errors were corrected before successful runs; final runs had no page errors.
- Phone page has pre-existing **photo-gallery horizontal overflow** outside the chat section; observed, not redesigned. Chat-language controls fit in the inspected screenshot. Inventory/payment controls, outer vehicle intro, legal link labels and some errors remain English in Spanish mode.
- Latest automatic build: **build OK** after fixing two index-signature accesses in the added test. No unresolved build errors.

## Remaining limits and deployment
**Verified:** EN/ES public UI choice persistence, typed request wiring, mocked greeting/reply rendering, TTS locale request, exact names and actual relay startup-language payload.

**Unverified:** audible live/TTS Spanish delivery, recognition accuracy/device microphone behavior, live delegated Spanish conversation, pronunciation, model-produced translations, actual submitted handoff language. No full multilingual-public claim, persisted live chat test or physical-device certification.

**Missing, not added:** showroom/card language choice; full shared inventory/budget/legal/error localization; deterministic visit/service reply localization; public support for the other nine Studio languages. Adding those would be a broader feature/copy pass, not repairing an existing selector wire.

Curtis owner **ASSIGNED, unchanged** from prior verification; no role or administrative changes/tests. No production writes, dealer settings/mapping changes, billing, customer contacts or publishing.

Changes are **preview-only**; live still has the reproduced reload/English-live-opening behavior until reviewed deployment. The branch contains prior unrelated work, so do not publish the entire branch for this repair.

- Live showroom: https://newlook.dealeriq.co/talk/7bd96accc2b58761d213940d0c0f29ac
- Live vehicle checked: https://newlook.dealeriq.co/v/35ceeae5614549bd
- Preview showroom: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/talk/7bd96accc2b58761d213940d0c0f29ac

Voice-language repair followed the GPT Live voice skill's language/opening/lifecycle guidance; provider calls were intentionally not exercised.