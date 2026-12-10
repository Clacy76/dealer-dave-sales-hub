# Team roster boundaries
- Store Admin retains the existing membership role key; shared label/eligibility helpers drive UI, while update_team_member rechecks tenant, active manager, self-change and protected ownership in Postgres so presentation never grants authority.
- PDF text extraction runs locally with lazy PDF.js; scanned rosters require a text export, because VIN-specific AI OCR is not a general employee-document service.
- Roster writes reuse authenticated tenant-scoped import/invitation RPCs; unique normalized email entries and locked invitation rows prevent retry duplication without granting memberships directly.
- Job titles are independent audit metadata linked to roster entries, never permission roles; existing roles are preserved and elevation requires an explicit reviewed choice.
- Invitations and sending email are separate unchecked choices; retries never automatically resend existing invitations, preserving provider idempotency and explicit send intent.
- Saved rosters load into the same tenant-scoped review with stored permissions preserved and invitation/email choices reset; loading alone never writes or grants access.