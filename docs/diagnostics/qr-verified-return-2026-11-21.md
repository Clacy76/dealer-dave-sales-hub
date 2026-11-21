# Verified QR return and readiness — November 21

## Result
Working: verified shopper can open My Chats and return to the exact vehicle/dealership link in empty and populated views, including reload. Existing email verification remains intact; no new email request, account claim or lead occurs.

Blocked: scan → verified → live start cannot safely be restored on the current shared production database. No Talk to D.A.I.V.E. CTA is shown while readiness is false. Application admission and original tenant/identity checks are unchanged.

## Actual readiness audit
- Surfaces tool: **main project current; no drafts exist**. Current environment therefore supplies no isolated backend for SQL validation. No new draft was created and no migrations applied.
- Repository review: no complete account-bound QR migration exists. `QR_VERIFIED_CONTRACT_READY=false`, identity returns `ready:false`, and `requireQrShopper` also unconditionally denies until a reviewed binding adapter exists. Flipping a constant does not implement security or enable a safe start.
- Read-only current database catalog: vehicle start/get/append/voice-use and showroom start/turn/submit remain anonymous-executable and have no consumer-owner or auth.uid reference. Legacy vehicle claim mentions consumer/auth identity but is not the verified atomic start contract. This confirms the earlier recorded blocker still exists; no RPC was called to start a session.
- My Chats reads only already-account-linked vehicle chats under caller RLS. A successful email verification does not manufacture a session or attach old anonymous history, explaining the empty view.
- Read-only tenant vehicle identity lookup identified one public available Hi Line 2018 Mercedes-Benz E 400 token `91c7bdae56df47fb`; another matching vehicle remains hidden and was not exposed in UI, fetched for photos or enabled. First identity query incorrectly asked for nonexistent trim column; corrected query succeeded without writes.
- Owner ASSIGNED per prior verified audit; no owner/role/MFA changes or new ownership test.

## Implemented return behavior
- QR My Chats link carries `returnTo` containing only canonical `/v/<16 hex>` or `/talk/<32 hex>` plus validated optional same-origin showroom selected vehicle/source. No email, credential, transcript or session secret in the link.
- My Chats displays Back to the vehicle or dealership above both empty and populated views. Exact public path stays in the URL through refresh and its sign-in link. Same-tab labels are optional sessionStorage display context, never authority; absent labels become “vehicle” or “dealership.”
- External URLs, protocol-relative destinations, fragments, unknown parameters, private keys, duplicated parameters and malformed token/selection are rejected. All destination routes still enforce their original resolver/admission guards.
- Pending status explicitly preserves email verification and names the isolated-environment prerequisite. No misleading chat-start button or anonymous fallback.

## Tests and preview
- 33 tests / 5 files passed: safe return invariants, verified identity, 15 direct handler admission tests, current welcome admission/photo safeguards, account-scoped My Chats/email rules.
- Actual route components with isolated browser network fixtures at 390×844 and 1280×1800: verified vehicle → empty My Chats → exact vehicle; populated transcript → exact vehicle; refresh; showroom return; rejected external return. Mocked confirmed identity retained, no verification mail or start, no unexpected endpoint calls, no page errors/overflow. Inspected screenshots in `/tmp/browser/qr-return`.
- These are isolated **browser fixtures**, not an isolated database or a successful real chat session. Chat start was intentionally not exercised against shared production.
- Temporary fixture route removed. Latest preview build OK. No production database writes, customer emails/messages, paid calls or publication.

## Exact action to unblock start
Authorize creating a **new isolated backend draft** for implementation and synthetic validation of the atomic verified-account vehicle/showroom session contract. Confirm the draft actually has its own test database before any schema writes; if creation falls back to shared production, stop.

In that isolated environment: implement authenticated atomic start with immutable consumer/dealer/vehicle/sign identity, read/turn/voice/submission ownership and expiry checks, same-dealer selection, showroom consumer read-own access, guarded legacy RPCs with compatibility plan, and account-bound live credentials. Test direct bypass, cross-account/dealer, retries/concurrency and preserved limits/consent before replacing admission gates. Publishing and applying a reviewed production compatibility plan remain separate approvals.

## Links
- Identified Mercedes vehicle preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/91c7bdae56df47fb
- My Chats returning to that exact vehicle: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/my-chats?returnTo=%2Fv%2F91c7bdae56df47fb
- Hi Line showroom preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/talk/8024f169ea109987e14907f0eb65a5a2
- Live unchanged: https://newlook.dealeriq.co

Opening a real vehicle QR can log a scan; verification used intercepted resolver requests, not real scan calls. Unrelated unpublished branch work remains; no whole-branch release is authorized by this change.