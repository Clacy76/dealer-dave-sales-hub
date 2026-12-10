# Internal DealerIQ Sales sign-in — December 10, 2026

## Scope and canonical entry

Internal CRM for people selling DealerIQ, not dealership staff.

Canonical live sign-in: **https://newlook.dealeriq.co/auth?next=%2Fsales**

Authorized users land at `/sales`. Platform administrators retain the existing authenticator/MFA requirement; tenant membership never substitutes for internal CRM access.

## Evidence and root causes

1. `/sales` correctly redirects anonymous visitors to `/auth?next=%2Fsales`, but the auth page previously waited for successful dealership membership/admin dashboard queries even with an explicit Sales destination. The December 10 direct dealer onboarding change also invoked `claim_direct_onboarding` for Sales logins. These were unnecessary dealership dependencies, not missing Sales role grants. The explicit target now navigates independently and Sales entry skips the dealership claim.
2. Forgot password discarded the original destination and successful reset always navigated to `/app`. Internal reps without dealership memberships could therefore reach “No dealership yet” instead of their CRM. Recovery now carries a sanitized `next`, and success returns there.
3. Missing/expired reset sessions had no recovery action. They now show a new-reset request form and a return-to-sign-in link; requests occur only on an explicit submission. The existing administrator MFA check remains before password changes.
4. Sales preapproval errors were ignored before role lookup, so a failed claim could look like missing permission. Errors now stop the access check with a retry action instead of masquerading as a denied role. The database's existing exact-confirmed-email preapproval function is unchanged.
5. Sales administrators' manually shared account links used the current editor origin and provided no share action for pre-approved people. Links now use the trusted production Sales entry. Admin UI explicitly distinguishes account confirmation, pending self-requests, preapproval and no-email-sent status. Account confirmation can be resent only through an explicit action by the person signing in. No new outbound invitation service was added.
6. Browser reproduction proved the signed-out auth gate overrode the shell's Sales sign-out destination with generic `/auth`, including while the old layout unmounted after arriving at auth. Both now retain the Sales login destination and the old gate does not redirect again on `/auth`; browser readback confirms `/auth?next=%2Fsales`. Existing dealer sign-out stays unchanged.

## Read-only account and invitation findings

- `marketingbyzip@gmail.com`: no existing auth account; an admin-origin internal Sales request is **preapproved**, recorded at 16:50:49 UTC. Two platform-admin invitations are open/unaccepted, expiring December 13. These are separate from Sales preapproval. The person must create and confirm this exact email before the existing Sales claim can activate access. No account, grant or invitation was changed.
- `whoward@tothpros.com`: exactly one existing, email-confirmed account matches this spelling. It has a platform administrator role, no separate `diq_sales_staff` row. Existing `diq_sales_role` gives that calling admin an implicit Sales manager role **only in an aal2 session**. This is intentional MFA enforcement, not a missing dealership membership. No password or grant was changed.
- Curtis's verified platform-owner record remains **ASSIGNED** (read-only count: one); ownership and legitimate grants were not altered.

## Production configuration and logs

- Email/password was already enabled; the idempotent check confirmed it without changing confirmation or provider settings.
- Trusted redirect list includes `https://newlook.dealeriq.co/**`. Site URL is the existing published Lovable-hosted alias. Explicit same-origin production auth/reset redirects prevent relying on that fallback; no domain or auth configuration was changed.
- Supplied December 10 production auth logs show earlier invalid-password attempts, then successful reset verification, MFA verification, password update and user reads for the existing Will account. They do not establish which password is now being entered, and no password was read or tested.
- Fresh analytics-log queries returned no rows. No new production password authentication or email-delivery test was attempted.
- The live public sign-in page was opened read-only; these source fixes are **not published**.

## Validation actually run

- **51 tests across 10 files passed** in the final run, covering Sales canonical/reset destinations, email/password submission and rejection, public account confirmation without grants, explicit confirmation resend, Sales preapproval ordering and failure, non-CRM denial, anonymous access, administrator MFA-before-reset, expired reset request, dealer/admin redirect regressions, auth cache isolation, route matching, existing dealer onboarding and Sales rules. Email/auth actions in these tests are mocked.
- Browser checks with fully stubbed auth/data responses and a disposable synthetic identity: anonymous `/sales` → Sales Team Login; wrong password remains on login; reset request is intercepted; successful login → `/sales` / My Leads; signed-in non-CRM identity → explicit access request/denial; expired administrator invitation has no Accept action and directs recovery to the owner; expired reset presents recovery. No real account, invitation, grant, prospect or email was created.
- Desktop and 390px mobile screenshots inspected; mobile has no horizontal overflow.
- Stubbed authenticated browser transitions emitted recoverable React hydration/concurrent-render warnings; unmocked public preview Sales/generic auth visits emitted no page errors. Full real-session production rendering remains unverified. The live public page reported a pre-existing missing service-worker script (404); that unrelated publishing artifact was not modified.
- Automatic compilation log: build OK. No manual production build was run.

## Remaining requirements

- Owner-reviewed publication of these source changes; do not silently publish.
- Real confirmation/reset delivery and first verified login must be checked by the invited person when permitted. This task explicitly excludes sending emails or modifying actual accounts, so no such test ran.
- Will must use his existing password or his own explicit reset flow and complete existing MFA. MarketingByZip must verify the exact approved email before Sales access can activate.
- An expired platform-admin invitation still requires the owner to issue a replacement through existing Administrator Access. Sales preapproval is distinct and does not expire with that platform invitation.

No database migration, account reset, actual role change, live email, provider charge or publication was performed.