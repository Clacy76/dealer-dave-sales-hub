# Hi Line website: verified chat inside the widget — 2026-11-23 (preview source only)

Cause: shopper verified in a separate first-party tab (email link); the iframe never got a session, and every chat call hit the unconditional `requireQrShopper` lock (no account binding existed).

Built (source, gated `QR_SIGN_BINDING_READY=false`):
- In-widget typed code: `signInWithOtp` then `verifyOtp({type:'email'})` in the same frame. No new tab/popup, no cross-site storage hand-off.
- Account binding on existing `dave_qr_chats` (same transcript/consent submit/CRM handoff): proposal `docs/remediation/10-verified-sign-chat-binding.sql` adds `account_user_id`, `entry`, `selected_vehicle_id`; `dave_qr_start_verified` (confirmed non-anonymous auth.users only, entry website/qr, same-dealer public available vehicle token, 20 new chats/hour/account, reuses legacy start + sign limit); `dave_qr_resume_verified` (own chat on same sign, rotates secret, returns customer/D.A.I.V.E. turns only); `dave_qr_verified_access`, run as caller before every inventory/turn/submit/photo/shopping call. Legacy anonymous RPCs unchanged (printed QR compatibility); legacy secrets fail the verified check.
- Widget resumes on reload when the frame still has its session.

Verified: throwaway local Postgres (bound start, other account denied, unverified/anon denied, other-dealer/hidden vehicle denied, resume rotates + hides staff entries, other sign null, legacy anon start works but not verified, bad entry, hourly cap after 20); 410 tests/56 files; embedded widget on stand-in Hi Line page desktop/phone: code typed in frame, wrong-code error, Send new code recovery, no new tab, page stays on Hi Line.
Not verified: a successful code login, first D.A.I.V.E. reply and reload through the browser (no isolated auth+database backend; DB and handlers tested separately).

Remaining release steps (approval each):
1. Email: default sign-in email contains a link only. Add the one-time code ({{ .Token }}) to the sign-in/magic-link template (requires email domain + auth email templates; global for every sign-in email).
2. Apply 10 SQL (isolated backend first if available; else shared after approval).
3. Set `QR_SIGN_BINDING_READY = true`, retest the full widget flow (code → first reply → reload → handoff) with a test account.
4. Publish (branch contains unrelated unpublished work).
Browser limits: in Safari/strict modes an embedded frame's storage may be partitioned or cleared; reload then asks for a new code (no insecure fallback). Resume rotates the chat secret, so a second open tab of the same chat must reload.
