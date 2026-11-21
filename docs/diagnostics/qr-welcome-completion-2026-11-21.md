# QR welcome and completion email — preview verification

## Status
- **Working in preview:** branded verification welcome, exact public vehicle title plus trim, vehicle-aware first text/live opening, dynamic dealer showroom opening, optional default-on device email choice, account-linked manual email/download, installation guidance.
- **Needs approval / blocked:** full QR admission and automatic completion-triggered delivery. The existing verified-entry gate deliberately remains closed. No database changes were made.
- **Sender:** managed sending domain was checked and is Active; the managed sending credential is present. Neither observation is proof of actual delivery; only mocked mail was used.
- **Owner ASSIGNED:** Curtis's verified platform/dealer ownership was established by the preceding authorized read-only audit and was preserved. No owner/admin grant changed; no new privileged feature was added or reverified against a live account this turn.
- **Deployment:** unpublished preview changes only. No production mail, customer session, lead, scan, paid voice/AI call or record mutation. Unrelated unpublished branch work still exists; whole-branch publication is not a scoped release.

## Exact paths
- Vehicle: https://newlook.dealeriq.co/v/478afec8180147ba
- Richardson sign: https://newlook.dealeriq.co/g/7bd96accc2b58761d213940d0c0f29ac → `/talk/7bd96accc2b58761d213940d0c0f29ac`
- HiLine standalone: https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2
- Website variant: same HiLine path with `?src=website&v=478afec8180147ba`
- Embedded website: https://newlook.dealeriq.co/embed/hiline
- Account retrieval/manual email/download: https://newlook.dealeriq.co/my-chats
- Install: https://newlook.dealeriq.co/take-dave

These are destination paths, not a claim that this change is live. Production vehicle QR may record a scan; verification used intercepted requests in the local preview, not production navigation.

## Welcome and actual first-turn wiring
- The pre-chat welcome reads dealership and vehicle from the existing public resolvers. Silverado fixture displays `2019 Chevrolet Silverado 1500 RST`; trim is not guessed or appended twice. General signs never claim a vehicle.
- Welcome reads “Welcome to [dealership]” / “Powered by DealerIQ”, with D.A.I.V.E. identity, short capability bullets, name/email fields, authorized-dealership transcript-review disclosure, legal links retaining draft-review labels, separate contact/marketing explanation, and save/email/install guidance.
- Verified vehicle text `vehicleChatStart` normalizes the returned first greeting using public facts; EN example: “Thanks for asking about this 2019 Chevrolet Silverado 1500 RST at Hi Line Motors. What can I tell you about it?” The live relay obtains the same exact vehicle/trim and uses the common greeting helper for its opening instruction. EN/ES retained; voice identity, model and interruption logic unchanged.
- Showroom `qrChatStart` uses its returned dealer/configured persona and admitted entry source: QR asks “What brings you in today?”; website asks the neutral “How can I help you today?”. Only a fresh zero/one-assistant-message start is normalized. Returning transcripts remain untouched. Website vehicle selection remains available through existing selection paths, without inventing an original scanned vehicle.
- Showroom browser speech reads that first returned greeting once after explicit microphone permission; restarting voice listens without repeating it. D.A.I.V.E. is pronounced Dave. Vehicle on-device fallback can read the returned first greeting before listening; no paid TTS request for an unpersisted normalized greeting.
- **Persistence limit:** existing RPCs still store their original greeting. Returned first-turn normalization does not rewrite production transcripts. Atomic persisted greeting/identity/session binding must be included in the isolated contract work; this is not claimed complete.

## Salesperson card audit
- `/card/$token` remains untouched. Existing public-card resolution plus `authorizeShopping` validates active card, exact dealer, exact representative's active same-dealer membership, and derives dealer/rep server-side. It has no original vehicle token; a chosen inventory car is separate and tenant-authorized.
- Three new read-only fixture tests exercised preserved dealer/rep context, no original vehicle, invalid-card denial before privileged reads, and inactive-membership denial. No card email/completion persistence was fabricated. Card conversations remain ephemeral until explicit attributed sharing through the existing form.

## Delivery: implemented preparation versus missing lifecycle
- The default-on **optional** email choice has upfront completion-only/verified-recipient/no-marketing notice. It can be turned off. Device choice survives reload and the same QR's identity transition; it is explicitly labeled not active yet and is not represented as durable server consent.
- Verified app users see the same device choice in My Chats. There is no server-persisted app preference or consumer ephemeral-chat completion contract, so app automatic email is likewise not claimed active.
- A server-only completion sender preparation accepts only an internal RLS receipt-reader adapter, revalidates confirmed non-anonymous identity, checks account/dealer/session binding and saved choice, and sends the fixed My Chats link template only for a completed/ended session with a completed customer→assistant exchange.
- The key `shopper-chat-completed:<user>:<chat>` remains identical across retries and completed/ended notifications. Managed sending handles delivery durability/retries/suppression after acceptance. Suppression is returned normally, never bypassed. Active turns, microphone stop, page close, inactivity, handoff/lead submission and empty/greeting-only sessions are not completion events.
- **No production adapter or completion trigger calls this preparation.** Current vehicle/showroom tables have no immutable completed/ended event and saved delivery choice; showroom sessions also lack approved verified account binding. No queue, cron, email tables or generic send endpoint were created. Idempotent send preparation alone cannot make completion durable.
- Manual `Email my chat link` revalidates verified email and account-linked vehicle row under caller RLS, sends only the authenticated retrieval URL, rejects empty/greeting-only/unfinished sessions, and rejects browser recipient/URL/transcript overrides. No anonymous transcript auto-claim. Manual links use existing request-id idempotency; automatic completion has a separate stable event key.
- Local Download/share remains supported by the existing transcript helper. iOS native share and physical audio were not exercised. The existing managed unsubscribe footer remains automatic and unchanged.

## Tests actually run
- `bunx vitest run src/lib/consumer src/lib/dave src/lib/qr`: **375 tests in 52 files passed** after final code changes.
- Actual handler fixtures exercised vehicle starts in EN/ES, showroom QR/website starts, preserved custom persona, returning transcript, current vehicle live startup and verified-entry denial before legacy RPC/AI.
- Completion mocked-mail tests exercised confirmed verified recipient, secure link, saved off, active/empty rejection, account/session/dealer mismatch, unverified/anonymous denial, retry key and suppression.
- Browser: 390×844 iPhone-style and 1280×1800 desktop; six entry variants each, all with mocked resolver/auth/mail. Verification gate mounted no chat/mic before admission, returning identity was not reverified but remained correctly blocked, optional off survived identity transition, no overflow/page errors/production writes.
- Post-admission showroom fixture at both sizes: one text opening, one on-device mocked spoken opening, no microphone before Start voice, stop/restart without repeated greeting. This deliberately mocks admission; it is not proof of a production QR session.
- My Chats fixture: current stored customer/assistant transcript download (111 bytes), manual verified-email link mocked, iPhone Add to Home Screen guidance, desktop continuation QR naturalWidth > 0, public vehicle/source selection retained.
- Screenshots inspected: phone/desktop vehicle welcome and phone post-admission transcript. Temporary fixture route deleted.
- Latest observed build after fixture removal: **build OK**, no unresolved build errors; `git diff --check` clean.

## Exact prerequisite / approval action
Approve an **isolated backend validation environment** for atomic verified QR session binding, direct-RPC ownership protections, persisted first greeting and optional delivery choice, immutable account/dealer-bound completion, and account-authenticated vehicle/showroom/app transcript retrieval. Validate atomic completion retry/reconciliation there, then connect that completed-event handler synchronously to the existing managed sender. No new email queue is required or permitted. Separately review the accumulated branch before any publication; no publication authorized here.

Real production mail, audible hardware voice, native iPhone sharing and a durable real completion event remain unverified.