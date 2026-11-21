# Shared QR welcome — preview visual redesign

## Implemented
- Actual shared QrShopperEntry, not a replacement demonstration page: full-width navy-blue to graphite background, dynamic dealership wordmark, existing silver DealerIQ logo and Powered by DealerIQ.
- Desktop two-column vehicle/welcome and verification layout; mobile stacked. Normal vehicle route passes only the first already-authorized photo from its existing public details result. No new inventory fetch, approval, visibility change or privileged image access.
- Exact year/make/model/trim preserved; absent or failed photo stays unavailable without substitution. General showroom does not invent a car or image.
- Compact conversation-topic chips are informational, not chat-start buttons. Verification/status card preserves the existing identity check and fail-closed readiness gate.
- Pending verified state excludes the shopper email from the display, says no conversation has started, and offers My Chats as primary with existing installation as secondary.
- Material AI, authorized dealership transcript-review and no-microphone-recording disclosure remains visible; expanded details are native keyboard-accessible disclosure with existing privacy/terms/legal-review links.
- Existing optional default-on device email preference retained; revised label explicitly says “once available” and automatic delivery remains visibly inactive. No marketing opt-in or new contact/lead creation.
- Installation supports an inline secondary presentation on this gate only; original sticky presentation on other screens retained, including device safe-area spacing.

## Verification
- 52 tests across eight files passed: identity and direct-handler denial, greetings, completion email rules, account-scoped requested email, install context, pending admission and supplied-photo failure/no-substitution tests.
- Actual routes reached by temporary router fixture links, removed afterward: `/v/478afec8180147ba`, `/talk/8024f169ea109987e14907f0eb65a5a2`, `/g/7bd96accc2b58761d213940d0c0f29ac` → showroom `/talk`, website `?src=website&v=478afec8180147ba`, and trusted-parent `/embed/hiline`.
- All tested at 390×844, 320×850, 1280×1800: unverified form and mocked OTP, verified pending, missing-photo Mercedes identity fixture, failed-photo fallback, showroom variations and embedded entry. No overflow, page errors or unexpected calls; no chat/voice/session start.
- Existing public Silverado approved image loaded at naturalWidth 1200. Read-only public photo-details request made, no QR scan performed. The Mercedes fixture intentionally has no photo: it proves exact identity and fallback, not availability of a production Mercedes photo. No borrowed Silverado image shown as Mercedes.
- Email-off choice survived the mocked verification transition. My Chats reached existing authenticated page; iPhone guidance and desktop QR loaded. Accessible extended details opened by click and closed by keyboard.
- Latest preview build OK; no unresolved errors. Screenshots inspected under `/tmp/browser/qr-visual`.

## Unchanged prerequisites and deployment
- Owner ASSIGNED per earlier verified audit; not reassigned or retested in this presentation-only change. No authorization, roles, tenant policy, schema or session binding changed.
- QR chat remains pending until isolated account-bound session/database protection is approved. Automatic transcript email still awaits durable authorized completion and delivery integration; this redesign does not enable either.
- Fixture identities and OTP only; no production verification email, provider send, customer message, inventory write or publication.
- Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app
- Live unchanged: https://newlook.dealeriq.co
- Unrelated prior branch changes remain; this is not a scoped production release or whole-branch publication approval.