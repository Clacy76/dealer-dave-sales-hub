# Clay employee invitation recovery

Rule: an employee who already verified their email must be able to sign in and return to Accept invitation, not be forced through account creation again. A confirmation screen must offer recovery without claiming an email was delivered.

## Evidence
- Read-only invitation and account checks: Zaltaan's Richardson invitation remains pending and valid until December 24, 2026; the account is verified and has signed in, but has no active membership. No account or invitation changes made.
- Uploaded screenshots show the staff invitation email and `/auth` with `mode=signup` showing Check your email. They do not show an expired invitation or failed acceptance.
- Managed sender is active with auth email enabled. Recorded sends exist for the recipient, but delivered/opened outcomes are not available.

## Places checked by reading code
- Team invitation `/invite/$token`: mixed account-creation/sign-in entry defaulted to signup. Replaced with separate existing-account sign-in and first-time creation links; both preserve the same invitation destination.
- Shared `/auth` used by team, platform-admin and internal Sales: signup showed generic Check your email even when the auth service returned success without a new email. Added conditional wording, explicit resend recovery using the submitted address, and sign-in/email-code alternatives. Returning to password sign-in preserves the address.
- Email-code login in `/auth`: previously dropped `next` in emailed link. Now preserves the validated destination and keeps `shouldCreateUser: false`.
- Platform-admin invitation: already provides separate sign-in and account creation links and preserves its own destination; no change.
- Reset password: already offers fresh-link recovery and retains validated `next`, with existing MFA requirements; no change.
- Staff invitation senders (individual and roster): send the canonical team invitation, not account confirmation; no sending changes. Roster excludes expired invitations. No new jobs or email infrastructure.
- Direct onboarding: existing verified users use the authorized attachment RPC; unverified identities remain pending until claim after verified sign-in. No grants or settings changed.
- Database `accept_invitation`: locks the invitation, rejects used/expired/wrong-email invitations, checks confirmation for roster entries and audits membership creation. No changes.
- Shopper QR entry and card gate: OTP paths already offer code entry and retry; these are customer identity flows, not employee invitations. No changes.
- My Chats: separate passwordless shopper transcript flow, not team account creation; no changes.

## Limits
No real emails sent, no actual-user sign-in attempted, no permissions or expiry settings changed, no production deployment. The screenshots do not prove a broken confirmation link; duplicate signup explains the misleading screen, not every possible mail-client issue.