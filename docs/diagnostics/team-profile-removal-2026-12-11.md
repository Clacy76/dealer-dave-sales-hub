# Team profile removal — December 11, 2026

## Owner decisions and deployment
Curtis selected the unassigned dealership client pool and explicitly approved this specific shared-data action after isolated validation. Owner ASSIGNED: read-back shows Curtis retains one active Owner membership at Richardson; zero team profiles have been removed there during this work.

The additive removal action is installed in Lovable Cloud. The new Sales Team controls are in preview; nothing was published. Other shared-data restrictions remain unchanged.

## Behavior
Sales Team now offers **Delete profile** for non-owner-level employees to active dealership managers. The confirmation requires an acknowledgment and an explicit **Delete profile & keep clients** action. Self-removal and Owner/GM/GSM profile removal are protected by the database, including secondary/inactive owner-level rows. Platform role alone is not dealership removal authority.

One atomic operation removes all of the employee's roles in this dealership from the team list and sets those memberships inactive. It clears their client/conversation assignments and reopens their current handoff claims. Another employee's assignment or claim remains intact. Client IDs, details, transcripts, deals, global identity/credentials, other dealerships and historical work are retained. Dealer business cards are disabled and that email's unaccepted local invitations expire. Tasks and appointments retain their historical assignee and require explicit manager review/reassignment; no invented replacement assignee.

An audit receipt records counts and the unassigned destination. Failure rolls back the action; a duplicate retry does not create another removal audit. Existing authorized reactivation clears the marker. Shared team readers exclude removed profiles, while ordinary Deactivate/Reactivate remains unchanged.

Managers retain RLS access to unassigned clients and linked conversations. The existing Leads list displays **Unassigned**; the lead detail's **Salesperson** selector can reassign them. Former employees lose this dealership's membership-based read access.

## Verification
- Disposable local PostgreSQL, actual applied SQL and captured current assignment/handoff guards: confirmed retained client/transcript bodies and IDs, all local membership rows removed, other-dealer/global-identity preservation, cards/invitations, retained tasks/appointments, owner/self/staff/anonymous/inactive/deleted-store/cross-dealer denial, mixed-assignee/mixed-claim handling, idempotency and audit-failure rollback.
- The local fixture uses the current customer/conversation SELECT policy expressions: managers can read unassigned records; the removed employee cannot read this dealership but retains their other dealership's access.
- 79 focused application tests passed: explicit confirmation, cancellation, persistent denied-action errors, authenticated RPC delegation and denial propagation, shared team-list filtering/reactivation, and existing onboarding/invitation/roster regression tests.
- Signed in as Curtis at the real Richardson Sales Team preview: non-owner Delete profile available, Curtis self-removal absent, acknowledgment gates confirmation, Cancel keeps row count unchanged. No delete was submitted on real staff.
- Automatic build checks passed after the changes; no production publication.

## Paths and rerun
UI: `/d/9a8a1f4c-9214-4462-a0f4-74ce194f03f6/team`.
Primary URL (unchanged): https://newlook.dealeriq.co
Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/9a8a1f4c-9214-4462-a0f4-74ce194f03f6/team

Code: `src/components/team/DeleteTeamProfile.tsx`, `src/lib/team/removal.functions.ts`, shared `src/lib/queries.ts`. Applied SQL: migration 0124 (0123 is superseded for mixed conversation assignment/claim handling).

`bun run test src/lib/team src/components/team/TeamRoleEditor.test.tsx src/components/team/DeleteTeamProfile.test.tsx src/components/team/RosterImport.test.tsx src/components/assistant/TeamOnboardingPanel.test.tsx --maxWorkers=2`.

`tests/sql/team_removal_local_test.py` uses only `/tmp/team-removal-db/socket`, port 55479, database postgres, user fixture; initialize a disposable PostgreSQL cluster there first. It resets only that local fixture's public/auth schemas, never managed credentials. Browser check: `/tmp/browser/team-removal/check.py`.

## Remaining verification
Real staff deletion and full live UI publication are deliberately unperformed. Existing unrelated SFTP deployment and other roadmap blockers are unchanged.
