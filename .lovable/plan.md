# Super-admin access audit (read-only findings) and smallest fix

## Findings
1. **Purpose:** DealerIQ Platform: an inventory and print portal backed by a real database, sign-in system and row-level access rules. It is not a static demo. Dave and the CRM modules are still placeholders.
2. **Global admin vs company admin:**
   - **Global admin:** the `platform_admin` role in `user_roles`, checked on the server by `has_role()` in the access rules.
   - **Company admin:** dealership `owner` / `sales_manager` in `memberships`, checked on the server by `has_dealership_role()` / `is_member()`.
   - **No demo role picker:** the `/admin` page also checks the role on screen, but the data is still protected on the server.
   - **Super-admin status:** **No super-admin is assigned.** The `user_roles` table has 0 rows, so `/admin` currently shows "Access denied" to everyone.
3. **Pages:** sign-in is `/auth` (email/password and Google). The admin area is `/admin`. Workspaces are `/app`, `/d/$id` and `/c/$id`.
4. **Owner email:** `mrlacystoyotas@gmail.com` is the **confirmed** `owner` of "Lacy Motors" and "QA Synthetic Motors (test data)". These are company-level roles only. **This account is not a platform admin.**
5. **Files:**
   - `drizzle/migrations/0000_migration.sql` (roles, `has_role`, policies)
   - `drizzle/migrations/0002_phase2_inventory.sql`
   - `src/lib/queries.ts` (`isPlatformAdminQuery`)
   - `src/routes/_authenticated/admin.tsx`
   - `src/routes/auth.tsx`
   - `src/routes/_authenticated.tsx`
6. **Password reset:**
   - **In the app:** there is no "Forgot password" screen (no `resetPasswordForEmail` call).
   - **Invites:** dealership invites create a link but send no email, because no sender email domain is set up.
   - **Google sign-in:** this is available and needs no password.
   - **Old passwords:** existing passwords cannot be retrieved.

## Smallest fix (needs your approval)
- Add one database change that gives `platform_admin` only to the existing account `mrlacystoyotas@gmail.com`, looked up by email. It does nothing if that account is missing.
- Optional: add a "Forgot password" link on `/auth` and a `/reset-password` page that use the built-in password reset email. Sending reset emails needs an email setup that works.
- No sign-in system replacement and no shared passwords.

## Check after the change
- Sign in as the owner, open `/admin`, and confirm the dealership list appears.
- Confirm a non-admin account still sees "Access denied".
