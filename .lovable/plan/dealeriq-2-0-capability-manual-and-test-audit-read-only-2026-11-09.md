# DealerIQ 2.0 Capability Manual and Test Audit (read-only)

## Goal
One evidence-based report of what DealerIQ 2.0 actually does today, with real screenshots of every main page. No feature building, no data changes, no publishing, no legacy or production changes.

## Deliverables
- `docs/dealeriq-2-capability-audit.md`: the full manual and audit
- `docs/capability-audit/screenshots/`: real screenshots (desktop, plus mobile for key pages)
- A summary in chat with the top blockers and next actions

## Steps
1. **Page inventory**: list every route file and every navigation label (consultant `/c`, dealership `/d`, `/admin`, `/super-admin`, public `/v/$token`, cards, Dave embed, stip portal), and match each label to its page.
2. **Feature status**: label each feature WORKING / IMPLEMENTED UNTESTED / PARTIAL / PLACEHOLDER / NOT BUILT / BLOCKED. Each label cites code, existing tests, release gates (`src/lib/release-gates.ts`), module status (`src/lib/modules.ts`) or a check run during this audit. Areas covered:
   - Dave: vehicle knowledge, QR chat, lead capture, appointments, handoff, follow-up, voice, trade, financing/credit, F&I, service, marketing, multilingual, embed
   - Executive Assistant: tools registry, naming, portrait, mic dictation, attention glow, speech bubbles, lead context; other agents (Copilot, Desk Manager, marketing)
   - CRM: leads, conversations, tasks, appointments, deals/pencils, paperwork, stips, alerts, map
   - Inventory: CSV import, feeds (DealerSync/HiLine), QR, stickers/print, photos, demo inventory manager
   - Dealer users/invitations/roles, Academy, marketing, HarborShield, analytics/executive dashboard, sandbox, super admin, billing, audit/security, legal/consent
3. **Read-only checks**: run the full existing test suite; run read-only database counts (tenants, vehicles, leads, feed sources, imports) and check the security linter. Record pass/fail exactly as reported.
4. **Screenshots**: sign in as the existing QA account and capture each main page: dashboard (both workspaces), inventory list/detail, lead list/detail, Dave Studio/chat, assistant card and open chat, QR/print preview (TEST only, nothing printed), settings, dealer admin, super admin, sandbox/demo, signage, marketing, deals, alerts. Pages that are blocked, need a role the account doesn't have, or fail to load are listed as inaccessible with the reason. Nothing is made up.
5. **Queued vs verified**: compare `roadmap.md` and recent docs against code, and keep "requested/queued" separate from "built and verified".
6. **Launch blockers and next actions**: rank P0/P1/P2 blockers (shared-backend isolation, unapplied remediation SQL, feed receipt unverified, SFTP/SSRF egress, credit provider, outbound dispatch gates, legal review, rename persistence, MFA) and give an owner-ready next-action list.

## Guardrails
- Database: read-only queries only, no inserts or edits
- Browser: navigation and reading only. No sending, no confirming, no imports, no printing, no public QR visits
- Private data (SFTP details, customer contact info, tokens) is redacted from the report and screenshots

## Technical details
- Playwright scripts in `/tmp/browser/audit/`, using the minted session restore; screenshots copied to the docs folder and to `/mnt/documents/capability-audit/` so they can be viewed in chat
- Tests: `bunx vitest run` with the full output saved to the log; summary counts go in the report
