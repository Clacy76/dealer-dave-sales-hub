# Administrator Access — 2026-11-09
- Login: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/auth (preview); published app not republished.
- Admin console: /super-admin · Administrator Access: /super-admin/admins · Invite claim: /admin-invite/<token>
- Owner: mrlacystoyotas@gmail.com — ASSIGNED (verified email, existing platform_admin preserved, marked platform owner). clacy@tothpros.com — no account exists; nothing assigned.
- Controls: list admins; grant verified existing user; 72h exact-email invite link (copy only, no email sent); cancel invite; revoke (type REVOKE); owner add/remove (owners only, type REVOKE). Blocked server-side: non-admins, self-revoke, revoking owners, last admin, last owner. All changes audited (actor/target/time) in platform_admin_audit.
- Tenant roles (memberships) unchanged and separate. Recovery: existing Forgot password flow at /auth.
- Verification: migration applied; owner row confirmed; admin unit tests. NOT run: live grant/revoke/denial with a second account (no test account; no unrelated people changed).
- Blockers: production corporate overview still requires MFA (aal2); admin-management RPCs don't. Other corporate mutations remain denied. Not published.
