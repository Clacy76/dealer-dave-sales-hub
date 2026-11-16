# Why registration doesn't create a dealership in DealerIQ Platform (read-only findings)

## Findings (verified)
1. **Two separate backends.** The marketing/registration project (489cde3d) uses its own database (project ref `hwcj…`, `.env` in snapshot). DealerIQ Platform (newlook.dealeriq.co) uses a different database (`znhw…`). Accounts, agreements and dealerships in one are invisible to the other.
2. **Marketing registration creates no Platform dealership.** Its signup/checkout writes `dealer_agreements` and Stripe events in its own DB (`src/utils/payments.functions.ts`, `src/routes/api/public/payments/webhook.ts`, `src/lib/stripe-webhook.ts:82` — "activation stays with admin/confirm flow"). No call, webhook or API to the Platform exists. Its "app" link points to the legacy `https://app.dealeriq.co/#/auth` (`src/components/site/layout.tsx:14`), not newlook.
3. **Platform has no inbound provisioning endpoint.** `src/routes/api/public/` contains only feeds, jobs, photos, renquest, stips. Nothing accepts a registration.
4. **Only trigger that creates a Platform dealership:** the `create_dealership` RPC (drizzle/migrations/0000/0001), called from the "Create dealership" form in `src/routes/_authenticated/app.tsx:59`. It inserts dealership + location + **owner membership** + audit, as the signed-in user. Platform signup (`src/routes/auth.tsx:61`) only creates the account; `handle_new_user` only creates a profile.
5. **Why he sees "add a dealership":** `/app` lists the user's active memberships; with zero, it shows the create form. So the cause is **missing membership for that login in the Platform DB** (either no dealership at all, or a dealership he isn't a member of, or a different email/account than the one with membership). Missing dealership and missing membership both produce the same screen.
6. **Hiline in Platform DB:** exactly one record (`18e41ad9`, created Nov 9, 245 vehicles, 8 members, not deleted). The "three Hilines" are not in this database; likely legacy app or marketing DB (not inspected — no access to those records from here).

## Not verified
- Which exact screen Curtis used ("DealerIQ 2.0" registration) and which email he signed in with on newlook; whether that email has a membership. Can check with a read-only count query on request (no PII output).

## Recommended minimal fix (needs your approval; touches two projects)
Option A (smallest, no cross-app link): change the marketing site's post-signup link to `newlook.dealeriq.co/auth`, and in Platform pre-fill the create-dealership form from the signup. Dealer still clicks "Create" once.

Option B (true auto-provisioning): 
- Platform: add `/api/public/provisioning/dealership` server route that verifies an HMAC signature (shared secret added by you in Secrets in both projects), validates input, and calls a new security-definer RPC that creates the dealership **plus an email-bound, expiring, single-use owner invitation** (reuse existing `invitations` / `accept_invitation`). No membership is granted until the owner signs in with that verified email — no first-signup-wins.
- Marketing: after agreement is confirmed/activated by admin, post the signed request once (idempotent by agreement ID) and email the invite link.
- Tests: signature rejection, duplicate agreement ID returns same dealership, invite only accepted by matching email.

Hiline duplicates: identify in the legacy/marketing system before any deletion.
