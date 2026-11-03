# DealerIQ Platform Roadmap

Statuses: Working / Needs Configuration / Blocked / Planned
Acceptance list for each phase: docs/original-crm-gap-checklist.md (original CRM screens mapped to phases).

## Current priority — Inventory & Print Portal
- [ ] Dealer-scoped trusted existing destinations and safe mapping intake
- [ ] Versioned self-service templates and actual-size Letter layouts
- [ ] Single/bulk PDF, QR PNG/SVG, snapshot print/reprint history
- [ ] Synthetic tests, QR decode, signed-in browser verification
- [ ] Needs Configuration: real existing vehicle URL/export and authorized source interface; no automatic sync adapter yet

CRM/Dave rebuild phases below are deferred, not deleted. Existing DealerIQ remains the customer sales experience. No publish, production domain changes, or live migration.

- [x] Phase 1 — Accounts, roles, dealerships, locations, invitations, workspaces, isolation
- [x] Inspected Academy: feed parser reusable (not its delete-missing rule); no Core Key QR found
- [x] Found Core Key QR = KoreKey in HomeGuide AI project (code reference only, no shared data)
- [x] Original CRM gap checklist reconciled with phases
- [x] Phase 2 — Inventory (photo cards, gallery, manual entry, CSV mapping, import runs/history, safe re-imports) — Working; scheduled HTTPS/FTP/SFTP feeds Needs Configuration
- [ ] Phase 3 — Vehicle pages, permanent QR, bulk print — reuse KoreKey (HomeGuide AI project) QR approach: qrcode.react pointing at a permanent public page, PNG download
- [ ] Phase 4 — Dave core + website widget + analytics data
- [ ] Phase 5 — Consultant cards, staff QR, badges, referrals
- [ ] Phase 6 — Leads, appointments, tasks, handoff, global search
- [ ] Phase 7 — Follow-up automation (email/SMS need providers; WhatsApp/push Coming Soon)
- [ ] Phase 8 — Academy integration (needs authorized interface) + Conversation Flow Manager
- [ ] Phase 9 — Payments, warranties, F&I, credit apps, lenders, rebates
- [ ] Phase 10 — Deal Desk / road-to-a-sale
- [ ] Phase 11 — Lender submission, e-sign, CRM/DMS (need providers)
- [ ] Phase 12 — Specialist workforce, voice, reporting, launch
- [ ] Migration plan for app.dealeriq.co (no domain change until reviewed)
- Canonical checklist: docs/original-crm-gap-checklist.md
- Open (non-blocking): scheduled feed type + sample/credentials; SMS/email providers (Phase 7)
