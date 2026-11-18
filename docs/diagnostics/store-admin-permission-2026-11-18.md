# Store Admin permission — November 18, 2026

## Current-state audit (live database and source)
- Actual dealership role enum: owner, sales_manager, consultant, inventory_staff. No separate dealership Admin exists, and no numerical role rank was found; explicit capabilities authorize access.
- Before: one sales_manager assignment, nine owner assignments; 21 invitations. Counts are unchanged after this work. No user assignments, invitation creation or sending.
- sales_manager already had dealer-wide management routes, inventory/print, Deal Desk, lead assignment/handoffs, settings, Dave configuration/testing, offers, lenders, marketing, follow-up configuration, alert routing, staff invitations and roster import. These permissions remain unchanged; disconnected providers and feature release gates remain blocked.
- Membership helper checks active user/dealer membership and nondeleted dealer. Auth establishes identity; route checks use membership-derived roles. Database RLS remains authoritative.
- Existing staff edit/deactivate/reactivate RPC was owner-only. This was the bounded operational gap completed here.
- Owner-only controls remain distinct: owner grants, feed activation, approved owner-only billing/caps and settings, protected commercial/program controls. Platform roles stay in user_roles; platform_require_admin retains aal2 MFA and verified platform_admin checks. Store Admin never substitutes for Super Admin.

## Changes
- Display existing sales_manager as **Admin**, Owner as **Owner** (previously Owner / Administrator), avoiding ambiguous duplicate Admin choices. No enum/key/assignment migration.
- Shared ROLE_LABELS updates Team, invite/edit confirmations, roster review/saved roster, invitation emails/acceptance, workspace picker and help role summaries. HarborShield selector and alert role badges use shared labels. Permission-denial messages, assistant onboarding and store administration wording updated consistently.
- Preserved Sales Manager / General Sales Manager employee job titles, roster parsing/fixtures and occupational Academy training labels. Job title never grants access.
- Applied `0081_store_admin_team_management.sql` using supported production database migration tool. Existing RPC now permits active same-dealer Admins to change/deactivate/restore other non-owner staff; retains audit writes, no self-change, owner-only ownership changes and last-active-owner protection. Protects all rows belonging to an owner, including secondary non-owner membership rows.
- No widened direct membership-write policy; only owners retain existing direct table write policy. No platform-role writes or invitations performed.
- UI exposes Admin staff controls only for eligible non-owner/nonself rows; Owner option unavailable to Admin in invite/edit and always absent from PDF roster import.

## Tests actually run
- 36 focused tests PASS across six files, process exit 0: team access, roster extraction/retry/authorization, invite links, workspace capabilities and platform/owner MFA/delegation.
- Disposable local PostgreSQL executed actual migration and synthetic fixture: Admin edit/deactivate/restore, owner management successes; self, owner promotion/modification, cross-tenant, platform-only, consultant, inactive Admin and deleted dealership denied; owner secondary membership protected; five successful changes audited, anonymous execute denied. Exit 0. No managed credentials or live records used.
- Signed-in real HiLine owner UI: one Admin option / distinct Owner; actual 18-row synthetic PDF upload/review retains GSM and Sales Manager job titles, selectable Admin, default Consultant; no confirm/import/invite.
- Browser-only membership presentation fixture: signed-in principal presented as Admin; other non-owner staff editable, self/owner not editable, Owner absent from invite/edit. This is UI verification, not a real Admin-account end-to-end mutation; all browser writes blocked. Screenshot inspected, zero page errors.
- Live readback confirms function installed, authenticated execute true, anonymous execute false, owner-only direct membership policy unchanged, platform MFA preserved. Assignment counts remain nine owners / one Admin, invitations 21.
- Latest observed automatic build OK at 18:48:22 UTC after final application edits. No unresolved build errors, no manual build command claimed.

## Audit limitations and preserved findings
- Existing owner direct-table writes can bypass RPC-only self/last-owner/audit protections. This preexisting owner-integrity issue is not an Admin escalation and was not broadened or silently fixed in this request.
- Outstanding invitations retain their preexisting acceptance/revocation semantics; no unrelated invitation redesign. Live accept_invitation currently uses FOR UPDATE, contrary to the older migration-only exploration assumption.
- Real signed-in Admin successful staff mutations intentionally not run because user prohibited actual assignment changes. Actual migration was exercised only with disposable records.
- Existing static downloadable manuals/screenshots may retain historical terminology; their binary contents were not regenerated. Current UI/documentation role labels updated.
- Expanded distinct GM/GSM/Finance permission roles remain a separate pending item; this request intentionally reuses the existing Admin permission suitable for GSM without converting job titles into grants.

## Release state
- Owner ASSIGNED, unchanged; no ownership inferred from Sunny or job title.
- Database staff-management support applied live; frontend remains preview-only until Curtis publishes. No agent publication, domains or external provider charges.
- Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app
- Team path: `/d/{dealershipId}/team`; store administration: `/d/{dealershipId}/admin`; published site unchanged: https://newlook.dealeriq.co
- Unrelated pending releases remain as tracked in roadmap.md; do not treat this as full-platform release approval.