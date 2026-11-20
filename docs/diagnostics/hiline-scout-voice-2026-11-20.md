# Hi Line voice / Scout comparison — November 20, 2026

## Status and scope

- **Working in preview:** existing on-device voice fallback now opens with a brief Hi Line greeting after explicit microphone permission, then listens; retains selected-vehicle text tools, spoken response, manual Interrupt, typed fallback and permission-error recovery. Stops on browser recognition errors, pagehide and queued handoff. Other dealer greetings/QR mappings unchanged.
- **Blocked:** Scout-equivalent public realtime streaming was not enabled. The existing public vehicle relay is not safe to adapt to showroom credentials without the controls below. This is not a completed realtime implementation.
- **Needs configuration/release review:** updated first-party launcher sets `allow="microphone; autoplay"`; the live launcher still lacks that attribute. No deployment, provider credentials, dealership records, customer contact or paid calls changed.
- **Owner:** existing owner grants preserved; ASSIGNED previously verified, not re-audited or changed in this public-only pass. New owner assignment is not required for these presentation/fallback changes.

## Exact paths

- Live embed: https://newlook.dealeriq.co/embed/hiline
- Live standalone: https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2
- Preview embed: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/embed/hiline
- Preview standalone: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/talk/8024f169ea109987e14907f0eb65a5a2
- Official parent: https://www.hilinemotorsinc.com/
- Standalone selected-vehicle fallback preserves `?v=<public vehicle token>`; token is revalidated by the existing same-dealer public inventory tool, not treated as authorization.

## Actual voice paths and benchmark

Academy Scout project `dd897f60-767d-4d20-b3ff-f0cc87242696` was inspected in a read-only snapshot. `AcademyScout` invokes its `useLiveVoice` WebRTC hook with a signed-in access token, streams remote audio, receives captions and retains usage/lifecycle handling.

Hi Line `/embed/hiline` and its standalone sign route both render `DealerQrChat`: browser recognition → complete `qrChatTurn` response → device `speechSynthesis` → restart recognition. Silence turn detection remains 1,400 ms. This is sequential browser speech, **not WebRTC streaming**; it does not have hands-free acoustic barge-in during speech. Existing Interrupt is a button that silences playback and resumes listening. No voice/model/persona or speed setting was replaced. Spoken default remains Dave to preserve pronunciation; visible identity remains D.A.I.V.E.

The Platform's `components/dave/use-live-voice` already supports WebRTC media/control cleanup. Its public `/api/live` server relay authenticates a **vehicle-chat** secret through `vehicle_chat_get`, not the showroom's `dave_qr_start` secret. Staff `/api/assistant-live` is authenticated and is not a public workaround.

## Why public realtime stays blocked

Read-only review of `src/lib/dave/live-relay.server.ts`, `src/server.ts`, sign-chat functions and related migration code found:

1. **Wrong credential contract:** no sign-session/dealer adapter to validate showroom secret, active sign authorization and selected vehicle in the same tenant.
2. **No durable active-call lease:** six cumulative starts per vehicle chat is not an active concurrency bound or public showroom session limit.
3. **Incomplete spend accounting:** startup uses existing hourly/monthly AI admission, but estimates about five minutes while the call permits ten; delegated Responses calls lack separate admission. Do not expand this paid endpoint until reservation/reconciliation covers the actual session and every delegated call.
4. **Access lifecycle:** no periodic revocation/access revalidation throughout a call.
5. **Published transport prerequisite:** `handleLiveRequest` expects request `waitUntil`; `src/server.ts` does not attach the execution context. Missing support returns 503. Successful dev adapter behavior is not published-runtime evidence.
6. **Speech grounding:** delegated answers use authorized facts and `guardReply`, but the live model's own spoken utterances are not all enforced through that guard. Instructions alone do not guarantee vehicle/price grounding.

Required next step is an isolated, approved sign-session realtime contract with leases, limits, guarded tools/speech and published transport verification; no shared-backend migration or paid session was attempted here. Existing vehicle and staff relays were left unchanged. Relevant workflow: GPT Live voice skill.

## Inventory, context and handoff preservation

No inventory/feed data selection or submission contract changed. Existing `shoppingInventory` checks the entry's dealership and available public vehicles, returns only authorized approved-photo URLs and grounded facts; all follow-ups carry the selected public token. Existing explicit consent/atomic handoff remains the only customer submission path. Browser fixtures demonstrated exact selected token attached to the voice text turn; no real leads were submitted. Fresh upstream inventory and real spoken grounding were not re-verified in this pass.

## Timing and tests

Local Performance measures contain names/durations only; no transcript, VIN, stock, customer identifier or remote analytics is retained:

- `hiline.voice.click-to-listening`: Start voice tap to recognition `onstart`, including permission and greeting. This is listening readiness, not WebRTC readiness.
- `hiline.voice.recognition-end-to-playback`: recognition-end callback to speech/media playback-start event. This excludes the preceding 1,400 ms silence window and is not an acoustic end-of-speech measurement.

Safe Playwright fixtures exercised real preview UI with fake recognition/device speech and mocked server responses at **390×844** and **1280×1800**. Observed greeting → listening → selected Jaguar question → spoken mock answer → listening resumed → Stop → permission error with Start voice and typed fallback available. Selected token was retained; no horizontal overflow or page errors.

Synthetic timings (instrumentation evidence only, **not real latency or performance claims**):

| Viewport | Click to listening | Recognition end to playback |
| --- | ---: | ---: |
| 390×844 | 85.1 ms | 35.9 ms |
| 1280×1800 | 75.2 ms | 51.5 ms |

Additional `/embed/hiline` welcome checks used a simulated trusted parent-origin message at both sizes; they did not prove real cross-origin microphone delegation. Browser voice tests also cover playback callback ordering and no listening restart after stopped speech. Existing public vehicle language and live-hook tests passed unchanged.

**Focused tests: 8 files / 25 tests passed.** Files: speaker, website launcher, timing, showroom voice, website embed, realtime hook, public live language and dictation. Automatic build log: build OK; no unresolved build error observed. Actual audible greeting/question/inventory comparison against Scout, device recognition accuracy, automatic barge-in and real acoustic latency remain **unverified**. No paid provider call or microphone hardware capture occurred.

## DealerSync / parent requirements

Live read-only browser inspection opened the official launcher and observed its iframe source is `https://newlook.dealeriq.co/embed/hiline` with **no allow attribute**. The top-level page's effective microphone policy was true; fetched response headers had no explicit Permissions-Policy. That does not grant microphone to a cross-origin iframe, and the child's effective live policy was not measured.

Prepared change to `public/hiline-dave.js` adds:

```html
<iframe src="https://newlook.dealeriq.co/embed/hiline" allow="microphone; autoplay"></iframe>
```

DealerSync must preserve that iframe delegation. If the parent sends an explicit restrictive header, it must permit the chat origin, for example:

```http
Permissions-Policy: microphone=(self "https://newlook.dealeriq.co"), autoplay=(self "https://newlook.dealeriq.co")
```

Do not overwrite unrelated parent policy directives. Every nesting ancestor must allow the feature. Browser/user permission is still required after Start voice; opening or browsing inventory never starts the microphone. When blocked, the existing standalone link keeps the selected vehicle token and text remains usable.

## Changed files / release

- `src/components/dave/DealerQrChat.tsx`: exact Hi Line sign token greeting, local timing, recognition-error/handoff/page lifecycle cleanup.
- `src/components/assistant/useDictation.ts`: optional recognition-start callback; other callers unchanged.
- `src/components/dave/useDaveSpeaker.ts`: optional actual playback-start callback plus guarded chunk indexing; default voice behavior unchanged.
- `src/components/dave/useDaveSpeaker.test.tsx`: playback/interrupt regression tests.
- `src/lib/dave/showroom-voice-timing.ts` and `.test.ts`: content-free local timing and clearing tests.
- `public/hiline-dave.js` and `src/lib/dave/website-launcher.test.ts`: fixed-origin iframe delegation and test.
- `src/components/dave/AGENTS.md`, `roadmap.md`, this report: scoped architecture/status evidence.

Preview-only. Publication is needed for these safe fallback/launcher changes; the branch contains earlier unrelated unpublished work, so **do not publish the entire branch without review**. No live QR, store flag, schema, role, provider or feed modification occurred. Public realtime launch remains blocked even if the fallback is published.