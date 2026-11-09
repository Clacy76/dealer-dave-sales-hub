# Owner review — release remains on hold

- Confirm an isolated staging backend; the connected backend currently serves preview and any future published app. No migration proposals in this folder were applied.
- Approve the schema diff only after reviewing actual table/function/trigger definitions; apply proposal SQL through the migration tool, not an ad-hoc query.
- Provide authorized owner, manager and two consultant test accounts in isolated tenants; do not modify the owner's roles or shared customer data to simulate them.
- Review privacy/terms drafts with counsel: legal operator/contact, jurisdictions, purposes, data inventory, consent, AI disclosures, retention/deletion, subprocessors, rights and breach response. No invented legal policy is approved by these pages.
- Marketing coordination: separately owned DealerIQ project `489cde3d-d4b7-4ad0-9e26-add77d713138`; align CTA destination, subscription/customer terms, privacy coverage, claims and support contacts. No changes or external messages were made there; owner approval is required to modify it.
- Stips reopening: verified malware quarantine/scanning, pre-body token authentication and rate limits, clean-only downloads, retention/storage recovery and legal clearance. Never use real customer files for tests.
- Feed reopening: approved exact provider domains and a vetted egress service that resolves all A/AAAA records and rejects non-global, private, loopback, link-local, multicast, reserved and metadata addresses; pins the connected address, rechecks every connection, rejects redirects and enforces received-byte/time limits. A DNS precheck followed by ordinary fetch is insufficient against rebinding.
- Follow-up reopening: isolated real PostgreSQL parallel-worker/lease tests, atomic task creation, provider idempotency/uncertain-send reconciliation and consent/timezone checks. No credential or live-send activation is authorized.
- QR reopening: A→B same-contact SQL plus customer/conversation/handoff/spotlight read-back with real authorized role fixtures; preserve A history, never update shared customer vehicle to B blindly.
- Real inventory: supply authorized feed/CSV, stock/VIN/destination and approved linked photos; synthetic fixtures do not qualify a public pilot.
- No publication, DNS change, production customer edits, document opening, or legacy cutover in this sprint.