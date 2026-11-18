# PDF team roster import — November 18, 2026

## Implemented
- Existing authenticated `/d/$dealershipId/team` now includes Add team from PDF.
- PDF.js locally reads actual text coordinates; editable full name, job title, normalized work email and phone; all valid rows selected, invalid/duplicate rows disabled, explicit confirmation and per-row outcomes.
- Permission starts as consultant regardless of job title. Existing eligible roles are consultant, inventory_staff and sales_manager. Owner is excluded. No GM/GSM/F&I permission expansion was made; those remain separate previously documented authorization work.
- Roster save grants no membership/access. Create invitation links and email sending are separate unchecked options. Existing recipient-bound email template and idempotency key reused, with active manager checks and no nested server-function invocation.
- Server handler validates inputs and fails closed on membership query/active RPC errors; writes use the installed tenant-scoped import_team_roster and roster_create_invitations RPCs.
- Existing normalized-email unique roster index, membership/pending-invitation checks and invitation row locking reused. Retry never changes an existing permission or automatically resends a pending invitation.
- Job title retained as roster-entry-linked audit metadata and displayed in Saved employee roster; no shared schema changes. Existing roster fields retain name/email/phone/permission.
- `/d/$dealershipId/onboarding` has no team step; its existing Staff invitations link in Import & activation opens the same Team importer. No duplicate onboarding importer added.
- Scanned/image-only PDFs clearly require a text export/manual entry. The existing OCR is VIN-specific AI, not an employee-roster OCR service; no paid OCR invoked.

## Checks actually run
- 19 focused Vitest tests pass, command exit 0: 12 extraction/retry/outcome tests, 5 server-handler authorization/tenant-scope tests, 2 invitation-link tests.
- Automatic production build/typecheck: latest `build OK` at 2026-11-18T18:06:02Z after final source change. No manual build run because the project harness owns builds; no independent build exit code claimed.
- Signed-in QA Synthetic dealership, actual one-page 18-row synthetic text PDF: name/title/email/phone extraction, multiword General Sales Manager/F&I Director, normalization, default consultant, duplicate correction, select-all and explicit permission change.
- Desktop 1280×1800 and mobile 390×844 inspected; no page overflow or browser errors. Review table scrolls horizontally on mobile.
- Confirmation declined; scanned-PDF limitation shown; separate email option unchecked; onboarding link verified. No real employee input, roster/invitation writes or emails during browser testing.
- Installed RPC definitions, roster unique indexes and tenant policies inspected read-only. End-to-end persisted import/concurrency/email delivery were NOT exercised against shared live data; write behaviors tested with synthetic adapters and actual handler mocks.

## Release status
- Existing platform-owner access unchanged (ASSIGNED standing grant); no new owner assignment requested or performed.
- No schema changes, role grants, live imports, invitations, emails, domain changes or publication.
- Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app
- Published site remains unchanged: https://newlook.dealeriq.co
- Physical Android, real scanned OCR and delivered invitation emails unverified.