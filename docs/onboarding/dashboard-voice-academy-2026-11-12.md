# Dashboard voice and Academy — preview increment

## Implemented
- Dashboard Start conversation requests browser microphone permission once and opens a continuous bidirectional Live WebRTC call. No per-turn Send/Stop. End immediately stops capture/playback; startup cancellation, unmount and document exit use the same cleanup. One shared microphone owner across Dave/dashboard calls. Echo cancellation, noise suppression and automatic gain control requested.
- Shared Dave browser hook; separate authenticated `/api/assistant-live` SDK relay, not the customer QR secret endpoint. Verified user/dealer authorization before paid connection and at every backend reasoning/tool step. SDK client delegation, retained native tool history, revision/late-fragment handling, automatic follow-up turns, greeting readiness, heartbeats, cancellation and final-event drain. Ten-minute explicit call limit; no automatic paid reconnect.
- Existing executive reads extracted once and reused by text/live. No privileged CRM reads, customer writes, outbound actions or bookings in voice. Existing reviewed confirmation forms remain authoritative. Voice history is call-local, not saved Academy progress or a new persisted assistant thread.
- Prominent Academy dashboard shortcut, persistent sidebar launch and top toolbar launch. Full text assistant and live workspace tool both return the actual clickable action. Verified `https://academy.dealeriq.co` redirects to the existing `https://dealeriqacademy.co/`; internal Academy catalog/routes unchanged. No CRM tokens, SSO assertion or progress fabricated.
- Text fallback remains available after permission, unsupported-browser, transport or playback failure. Playback recovery only appears when the browser blocks it.

## Evidence actually run
- 52 tests across eight selected voice/Academy/access/executive/photo suites passed. Mocked SDK relay executed Academy lookup through commentary return, second automatic follow-up, retained tool history and End; unauthorized startup never connected. Shared media tests verify no pre-start recording, canceled permission cleanup and single microphone owner.
- Signed-in HiLine desktop (1280×1800) and mobile (390×844): Start visible, one click requested capture; End stopped the mocked track and detached playback. No real audio/model call. Academy lookup displayed unavailable-progress notice and actual link; clicking reached the existing Academy site. Zero page errors and no mobile document overflow. Screenshots inspected.
- Real preview WebSocket endpoint opened and rejected a fixture invalid credential before creating a paid session.
- Owner **ASSIGNED**: active owner membership verified in current database and in signed-in browser. No role/grant/MFA changes.
- Latest automatic build/typecheck: **build OK**. No manual production build or publication.

## Remaining / honest limits
- Natural audible voice, actual end-of-utterance timing, echo behavior, low latency, robust barge-in and mobile Safari microphone/playback need manual hardware validation. Mocks verify wiring and continuation, not heard audio. No paid voice inference was invoked during this turn.
- Academy has no authorized learner-progress API or verified user linking/SSO in this project. Course enrollment/current lesson/last completion/progress/certificates remain unavailable until connected. User must sign in to Academy independently.
- Shared endpoint deployment/runtime and real voice remain unverified on the published site; code is preview-only. No publication authorized or performed.

## Photo work preserved and advanced offline
- Corrected the unapplied photo proposal's CASE parsing and phase-variable ambiguity. Nine synthetic SQL scenario groups passed in disposable local `photo_fixture` only: owner/dealer/phase rejection, idempotent job, serialized leases, object-required commit, three private photo rows, explicit approval, revocation and denied direct client commits. Storage objects in this test are synthetic metadata rows, **not a deployed byte-to-storage integration**.
- Eight isolated Python image tests passed. Photo intake remains hard-coded disabled. No shared schema application, real source request, storage/inventory write or provider-rights assumption.
- Still required: written DealerSync copying/storage/display terms and approved rate/bandwidth, signing secret setup, actual non-live sanitized-byte→private-storage end-to-end validation, isolated egress validation and explicit owner activation for three covers. Later 233 covers/full galleries need separate approvals.

## Changed files
- `src/components/assistant/ExecutiveAssistant.tsx`, `AssistantDock.tsx`, scoped `AGENTS.md`
- `src/components/WorkspaceShell.tsx`
- `src/components/dave/use-live-voice.ts`, `use-live-voice.test.ts`
- `src/lib/agents/assistant-live.server.ts`, `assistant-live.test.ts`, `assistant-relay.test.ts`
- `src/lib/agents/executive-data.server.ts`, `executive.functions.ts`, `executive.ts`, `assistant.functions.ts`
- `src/lib/academy/launch.ts`; generated Gateway model declarations
- `src/server.ts`, `live-vite-plugin.ts`, root `AGENTS.md`, `roadmap.md`
- `docs/remediation/05-hiline-photo-intake.sql`, `tests/sql/hiline_photo_local_test.py`, this report

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9

Published site unchanged: https://newlook.dealeriq.co