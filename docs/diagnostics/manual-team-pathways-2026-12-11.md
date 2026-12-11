# Manual team pathways — December 11, 2026

## Rule
Adding a person must accurately explain whether dealership access and a usable sign-in are ready. Retrying an already completed authorized setup must not fail or reset the person's credentials.

## Evidence
Will has active owner memberships including Richardson. His audit records show two successful direct attachments at 17:52 and 17:56 UTC. Auth logs show password sign-in failures afterward, but do not identify which account those failures belong to. Jackson Thompson's confirmed account has Inventory / Printing access and no password; this demonstrates why the starting password entered in the setup form cannot sign in to that existing account. The form intentionally preserves confirmed accounts' credentials.

## Paths checked
- Sales Team `/d/$dealershipId/team`: read invitation creation, role editing and cache refresh. Existing-role manual setup formerly raised the exact RPC duplicate error. Now both manual setup and email-code setup recognize that authorized outcome as complete.
- DirectTeamOnboarding: read both modes; verified real existing-role retry in both modes, with no email sent, credentials changed or membership written. Existing-account outcome now explicitly states that the entered password was not applied and gives existing password/email code/Forgot password choices. Errors remain visible under the form.
- Employee roster: read upload, saved review, confirmation and per-row import logic. Loading the 18 saved Richardson employees succeeded in the browser. Roster-only save does not grant access; invitations remain separate explicit choices. No manual add-row control exists in this roster review; direct setup is the manual account path.
- `importRoster` / `commitRoster` / live `import_team_roster`: read tenant-manager guards and duplicate-safe outcomes. No credential writes; follows the rule for roster-only operations. Focused tests pass. No real roster save exercised.
- Direct setup server functions and live `direct_onboard_team_member`: read caller, tenant, active dealer, non-owner, self-change and duplicate-role checks. Exact authorized duplicate outcome now handled without swallowing any other denial. Real self-change attempt remains denied.
- `auth_user_id_for_unconfirmed_email`: read live definition and migration; lookup restricted to unfinished accounts and service role. Existing confirmed credentials remain protected.
- `/auth`: read password sign-in, email code, verification, direct claim, and Forgot password. No setup-password assumption. Code verification/sign-in not exercised with a real employee.
- `/reset-password`: read recovery-session and MFA protections. Credential changes remain user-authorized; no real password reset exercised.
- `/invite/$token` and live `accept_invitation`: read email-bound, expiry/single-use and role attachment checks. Invitation acceptance is distinct from entering a starting password. No invitation accepted.
- Live `claim_direct_onboarding`: read verified-account pending-code claim and audit behavior. No credential creation or reset.
- Individual and roster email send: read explicit delivery and pending invitation checks; no starting-password promise. No email sent.
- Background paths: source search found no background caller of the manual setup functions or dedicated background account/password setter in this flow.

## Verification
65 team/roster tests passed across nine files. Automatic build OK after code changes. Signed-in Curtis browser checks passed for self-change denial, existing Inventory / Printing retry through both modes, correct credential guidance and all 18 saved roster rows. No new/unconfirmed real account created during this turn; those provider branches remain unverified end-to-end. No production publication. Existing owner access ASSIGNED and unchanged; MFA and platform/tenant separation unchanged.

## Pending
Will's exact error/location remains requested. Existing employee accounts with no password must use their own email-code or password-recovery flow; no manager reset of confirmed credentials was added. Published code has not been changed by this turn.
