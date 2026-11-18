# November 18 signup bridge and website autofill

## Receiver diagnosis (read-only)
- Exact production receiver: https://newlook.dealeriq.co/api/public/provisioning/registration — unsigned no-write POST returned HTTP 503 `not_configured`.
- Local preview receiver returned the same HTTP 503. External preview URL returned hosting HTTP 401, not a provisioning result.
- Platform secret-name listing has no `DIQ_PROVISIONING_SECRET`; no values were read or exposed. Do not generate an app-only secret: both projects must store the same shared signing value, at least 32 characters.
- Live `registration_provisioning` table is empty. Exact Volkswagen name search found no Volkswagen-named dealer; HiLine exists and was not changed. This is not proof that no differently named Volkswagen record exists. Do not create/map anything without reviewing the sender agreement and precise dealership identity.
- Installed RPC definitions contain fixed `_exists` idempotency and verified-email owner invitation acceptance. Platform owner is ASSIGNED (existing verified sign-in); Volkswagen registration owner assignment is PENDING/unproven. Existing grants/MFA unchanged.
- v1 sender contract remains unchanged, documented in registration-contract.md. Confirmed agreement → signed POST → inspect response → returned claim URL → verified matching account accepts → membership/dashboard. Paid registration alone or a setup-prefill URL cannot grant owner access. Sender source was not inspected in this turn; compatibility is contract-level, not an end-to-end claim.

## Implemented
- Existing members no longer get trapped by legacy `setup=1`; explicit workspace switching still works.
- Authenticated website fetch action in workspace setup, public address-pinned HTTP(S), peer IP check before sending HTTP, verified TLS hostname, redirect re-resolution, 12-second budget, 512-KiB page and 16-KiB DNS received-byte caps, no cookies/authorization/client secrets, no paid provider calls.
- JSON-LD dealer/group/local-store candidates and scoped contact microdata; cautious metadata fallback. User edits preserved, missing fields blank, multi-candidate selection required. Logo URL is extracted and reviewable only; automatic logo storage is intentionally not performed because existing creation RPC has no logo argument and image ingestion needs separate validation.
- URL query strings/custom ports/private hosts blocked. HTTPS downgrade blocked. JS-only/compressed/oversized/unavailable pages use manual entry. Full browser rendering/contact-page crawling is not implemented.

## Evidence
- Focused tests: 52/52 passed, four files, exit 0 (extraction, group selection, missing fields, form nonoverwrite, URL/private address/redirect/abort bounds, existing-member routing, provisioning signature/replay/idempotency).
- Signed-in browser: `/app?setup=1` directly reached an existing authorized dealer dashboard; `/app?switch=true&setup=1` allowed unsaved setup review.
- Actual server-side GET of https://example.com succeeded; page returned uncertain metadata with no invented contact fields. Existing manually entered dealership name stayed unchanged.
- Mobile 390×844: private address rejected with actionable message, manual values unchanged, no horizontal overflow/page errors. Desktop 1280×1800 captured. No Create dealership action used.
- Preview build verified through automatic build log; do not mistake a preview build for production deployment. Hosted pinned-socket behavior remains unverified and fails closed if peer/TLS support is absent. Sales Tower-specific setup visual variant was not separately browser exercised; controls use existing semantic theme tokens.
- No database mutations, invitations sent, real dealer creations/merges, customer emails, provider calls with charges, or publishing.

## Open blockers
1. Shared signing value must be saved in both projects, and production configuration deployed after approval.
2. Sender must confirm exact v1 request/signature and route to returned claim URL; no authenticated signed production registration test was run.
3. Volkswagen's exact agreement/email/identity must be reconciled before any mapping/creation. No ownership inferred from website.
4. Hosted runtime website peer/TLS verification and real dealer-site extraction need post-deployment checks; localhost public retrieval succeeded.