# Automatic salesperson profile cards

## Delivered
- `Save profile` calls the authenticated self-only `save_my_profile_and_card` RPC. Name, title, phone and existing account email synchronize with that person's cards in active, non-removed dealership memberships. The page refreshes the profile, own card, dealership card list and team list, and scrolls to the card.
- Active membership insert/reactivation prepares one card using profile contact details. This covers in-person onboarding, verified invitation acceptance and other already-authorized membership writes; pending invitations alone do not grant access or create cards.
- The shared manual setup form calls the manager-only missing-card preparation RPC after successful attachment/creation (including existing-account retries), refreshes card queries and offers the My Card & Profile destination. When a manager saves their own profile, missing active team cards are prepared as well. Loading the page alone does not backfill the team.
- Each saved card has Print QR card. Print and PNG QR destinations use the stable public `/card/<token>` path on newlook.dealeriq.co, not the preview origin. Existing card controls remain available for optional introductions/customizations.

## Protections
- Existing permanent card id/token, intro and off state remain unchanged. Missing-card preparation does not overwrite existing custom contact fields; an explicit profile-contact save does sync the contact fields, including across that user's active dealerships.
- No credential, owner grant, membership role, lead/customer assignment, public-contact consent or staff-photo access changes. Removed/inactive memberships and inactive dealers are excluded. Card deactivation is never silently undone.
- Helper/trigger functions are not callable by customers or ordinary authenticated callers. Tenant team preparation requires an active manager; profile save derives the target user from auth.uid(). Existing RLS/public-card and verified-shopper pathways remain unchanged.
- Additive migration 0125 installed after disposable SQL verification. Live platform administration's existing MFA guard was read and is already captured in migration 0092.

## Verification
- `python3 tests/sql/profile_cards_local_test.py`: exact proposed SQL tested in disposable Unix-socket PostgreSQL, real original card schema/identity guard. Single-save contact sync, membership preparation, retries, preserved token/bio/off, active/removed/inactive-dealer/other-dealer/anonymous denials, manager-only preparation and private-helper execution checks passed.
- 87 focused card/team tests passed, including new manual setup created/attached, pending code and preparation-error tests.
- `/tmp/browser/profile-cards/check.py`: actual signed-in Curtis profile page opens; browser-isolated fixture exercises Save profile → generated QR/contact form/list refresh, real PNG download, and list printing with correct stable token and browser print invocation. Screenshots inspected. No real profile-save or employee setup was submitted.
- Latest automatic build: OK. Curtis's Richardson owner grant remains ASSIGNED (one active owner membership).

## Deployment and limitations
- Database synchronization is installed on the shared Lovable Cloud instance; UI changes remain in preview until publication. Nothing published.
- Physical printer output, a newly created real employee account and real provider sign-up are not exercised in this turn. Existing photo upload remains unchanged.
- Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/c/9a8a1f4c-9214-4462-a0f4-74ce194f03f6/profile
- Existing public app: https://newlook.dealeriq.co
