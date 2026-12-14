# Team role-change collision

## Rule
Changing one employee's selected Team role must succeed even when that role already exists, without duplicating access, replacing unrelated roles, crossing dealerships, or changing identity/card/customer history.

## Confirmed cause
The Team editor called `update_team_member` with a selected membership id. The function unconditionally updated that row's role. The live uniqueness constraint covers `(dealership_id,user_id,role)` including inactive/removed records. Read-only verification found Gary Michael Van Zant in Richardson with an active consultant row and a separate inactive, removed sales_manager row. An UPDATE from consultant to sales_manager collides with that retained record. No Gary writes were made; final read confirmed both original ids, roles, activity and removal state unchanged.

## Change and semantics
- Ordinary promotion keeps the selected membership id and location.
- Existing target: retain target id/location, apply requested active state, retire only the selected source as inactive/removed while retaining its original id/role/location. Unrelated memberships remain untouched. Active restore uses the existing removal-marker trigger.
- Same request after completion is a no-op; no duplicate audit.
- Dealer-before-membership locks serialize role edits and profile removal, with owner/self/tenant checks revalidated. A narrowly handled unique collision reconciles a target concurrently inserted by onboarding/invitation upserts.
- Last-owner protection checks the projected final owner count. Audit failure rolls the entire change back.
- New UI wrapper requires the selected dealership and exact source id; old RPC remains compatible and uses the same protected transaction. No constraint removed, policies weakened or profile/link data rewritten.
- Team refreshes its list, membership roles and cards after success. Editor blocks overlapping submissions. Earlier management /d Team/profile navigation is retained.

## Related paths checked by reading
- Team role Save and Deactivate/Reactivate: both go through the selected-dealership wrapper; fixed.
- Legacy update_team_member callers: same transactional core; fixed without changing signature.
- Direct/in-person onboarding server functions and direct_onboard_team_member: existing exact-role upsert/reactivation; completed active-role duplicate is handled as existing access, not a new identity. Already avoids this role UPDATE bug.
- Invitation page /invite/$token and accept_invitation: exact email-bound acceptance and target-role upsert; retains unrelated roles. Already avoids this collision.
- claim_direct_onboarding: verified-email pending invitations use target-role upserts. Already avoids this collision.
- RosterImport/importRoster/import_team_roster: saved metadata/pending invitations; existing members are skipped rather than promoted. Not this role-change path; unchanged.
- Pending invitation role editor/saveInvitationRole: changes invitation data, never membership roles; unchanged.
- remove_team_profile: atomic profile soft removal, not role replacement; dealer-first lock order retained. No retained client/history changes.
- membership_prepare_profile_card and team_membership_restore_marker: existing card identity preparation and active restore semantics retained; no profile fields rewritten by role changes.
- Corporate Sales CRM: separate diq_sales roles; preceding independently gated /sales entry and management navigation regression tests passed. Not a dealership role writer.
- Source search found no background job using update_team_member or direct application membership role UPDATE outside the Team path.

## Checks
- Disposable Unix-socket PostgreSQL, actual applied 0127 SQL: ordinary promotion, removed-target restore, active-target reconciliation, repeated requests, concurrent same request, two-source merge, concurrent onboarding target insert, audit rollback, last-owner concurrency, self/owner/hidden-owner/inactive/deleted/anonymous/cross-tenant denials; unrelated membership/location/profile/card/customer history preserved.
- 55 focused Vitest tests passed, including editor submit gating and preceding workspace/switch/tenant/Sales CRM regressions.
- Signed-in Curtis browser with isolated network responses: Save and confirmation, exact dealership/source/role/active RPC once, refreshed retained target, /d Richardson Team/profile management unchanged. No real employee mutation submitted.
- Live read confirmed both replacement functions and concurrent-insert handler exist.
- Build OK after application/test changes.
- Curtis owner ASSIGNED, no role grants. Full real employee mutation intentionally untested. Gary's next confirmed Save will exercise the installed fix.

## Release
Shared Lovable Cloud functions are updated now, affecting old/new clients without changing rows during installation. Frontend and preceding workspace navigation changes are unpublished. Last publication observed: 2026-12-14 18:32:37 UTC, commit 722007a. No publication performed in this task.
