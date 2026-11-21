# QR verified shopper entry — November 21, 2026

## Status: partial preview implementation; not ready to publish

Curtis platform owner: **ASSIGNED** (existing verified access preserved; no role or MFA changes). Verified shopper/session database binding: **PENDING**.

### Working in preview
- Mobile-first name/email magic-link entry and concise AI, dealership transcript-review, no-microphone-recording and separate-contact-consent disclosures with existing draft legal links.
- Normal vehicle `/v/{token}`, showroom `/g/{token}` → `/talk/{token}`, direct `/talk/{token}`, QR-backed website variant and authorized HiLine `/embed/hiline` all reach verification rather than mounting text/voice/prompts/walkaround.
- Returning verified identities are revalidated by the Auth server, not trusted from local state. They are not sent another verification automatically, but chat stays closed because the binding contract is absent.
- Vehicle/showroom token, optional selected vehicle and website source survive same-origin verification and existing install continuity; no chat secret/email/auth token travels in links or recent visits. Name is user-stated profile metadata, not independently verified identity or authority.
- My Chats now uses server-side verified identity plus explicit `consumer_user_id` filtering and existing RLS. It reads already-linked vehicle chats only; automatically claiming local anonymous history was removed. Staff permissions and historical records remain unchanged.
- Account-linked visible customer/assistant transcript download works on phone/desktop. Requested email uses the configured existing sender, a fixed template, a verified-email-only recipient, account-scoped chat lookup and event idempotency. It sends a My Chats retrieval link, not a public transcript or attachment. Suppression is respected. Browser cannot supply recipient, URL or transcript.
- Application vehicle start/turn/submit/claim, showroom start/inventory/turn/submit/photo, shared QR inventory, vehicle TTS and public live-voice handshake refuse before legacy session reads/writes/AI. Unrelated card/personal-shopping and staff chat paths are not gated by the QR change.

### Blocking database findings (read-only audit)
The deployed `vehicle_chat_start/get/append/voice_use/submit/claim` and `dave_qr_start/turn/submit/inventory/photo_path` RPCs remain executable by anonymous callers. Existing get/turn paths trust hashed per-chat secrets, not verified account ownership. The showroom table has no consumer account binding. Vehicle chat has `consumer_user_id`, but existing start does not populate it; the legacy claim RPC uses submitted contact email plus local secrets. RLS has shopper read-own only on vehicle chats; showroom staff read is manager or assigned-customer scope.

**Important:** preview application locks do not revoke direct database RPC access. Complete endpoint-level enforcement cannot be claimed. Nothing in this turn changed live database grants, schema, sessions, customer records or provider settings. Email auth was confirmed already enabled; sender domain was reported Active. No production email, OTP, lead, chat, scan or paid AI was initiated during testing.

## Exact action required to finish
Approve/provide an **isolated backend draft/staging environment** for this task. In that isolated environment, authorize review, implementation and synthetic validation of:
1. Atomic start with confirmed non-anonymous `auth.uid()` plus name/email snapshot and immutable dealer/original vehicle/sign binding; no automatic historical backfill.
2. Mandatory owner matching on every session read/turn/submit/photo/inventory/voice admission, expiry/revocation and selected-unit same-dealer verification, including direct SQL RPC access. Revoke/guard legacy secret-only entrypoints with a reviewed compatibility plan; do not silently break published clients on the shared database.
3. Caller-scoped showroom consumer reads/My Chats, authorized staff identity metadata projection under existing dealer roles (without widening staff transcript scope).
4. Account-bound live credentials, periodic revalidation and existing limits, plus atomic consented submission identity/contact consistency. Existing limits/lead rules cannot be bypassed with a privileged multi-write adapter.
5. A scoped deployment plan after isolated regression validation; publication remains a separate Curtis approval.

No SQL was applied or presented as tested. Adding auth middleware alone would still allow token substitution/direct RPC bypass, and privileged server writes would bypass the requested atomic authorization; neither was used as a workaround.

## Actual validation
- **339 tests / 44 files passed**: all D.A.I.V.E. and consumer suites, staff session guard and website analytics tests. Fifteen real-handler admission tests cover direct start/turn/submit/photo/TTS/voice/shared QR inventory and stolen secret rejection before RPC/paid work. Six private chat/mail tests use mocked mail. Existing towing/walkaround/language tests explicitly mock only admission so post-admission domain regressions remain covered; they do not establish live chat readiness.
- Browser fixtures at **390×844** and **1280×1800**: six entry variants each; name/email verification requests intercepted; returning-account identity fixture; no chat mounting/auto-claim; account transcript download (111 fixture bytes); one mocked requested mail link per viewport; no overflow/page errors/production writes. General QR redirect and HiLine trusted parent/VIN handshake were mocked, not a real hosted iframe/cross-device session.
- Install: existing iPhone Safari Share → Add to Home Screen guidance rendered; desktop public-context QR image loaded; public visit storage contained source/selection and no credentials. No native App Store link, manifest/service-worker changes or device installation occurred. Android hardware and actual browser install prompt remain unverified. iOS installed storage remains separate and requires same-email verification.
- Latest automatic preview build **OK**; temporary QA route removed. Legal copy remains draft pending legal review. No audible voice or real verification email/delivery was tested.

## Exact links / deployment
- Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app
- Vehicle preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/478afec8180147ba
- Richardson showroom preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/g/7bd96accc2b58761d213940d0c0f29ac
- HiLine website preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/talk/8024f169ea109987e14907f0eb65a5a2?src=website
- My Chats: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/my-chats
- Existing installable shopper app: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/take-dave
- Existing published site: https://newlook.dealeriq.co — **unchanged; not published this turn**. Whole-branch publication would include unrelated work and must not be used as a scoped release.

The PWA skill informed preserving the existing install flow without new manifests/workers or fabricated store links.