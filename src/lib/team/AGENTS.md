# Team roster boundaries
- PDF text extraction runs locally with lazy PDF.js; scanned rosters require a text export, because VIN-specific AI OCR is not a general employee-document service.
- Roster writes reuse authenticated tenant-scoped import/invitation RPCs; unique normalized email entries and locked invitation rows prevent retry duplication without granting memberships directly.
- Job titles are independent audit metadata linked to roster entries, never permission roles; existing roles are preserved and elevation requires an explicit reviewed choice.
- Invitations and sending email are separate unchecked choices; retries never automatically resend existing invitations, preserving provider idempotency and explicit send intent.