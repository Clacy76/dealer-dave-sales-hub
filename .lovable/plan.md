# Audit: conversations, deal desk, trade-ins, lenders, feeds

This is a read-only audit; nothing was changed. Evidence comes from the page files, the database tables, and the module status list in `src/lib/modules.ts`.

## 1. Conversation inbox, Dave, staff handoff, logging, SMS/email: MISSING (placeholder page only)
- The Conversations, Leads and Follow-Up pages only show a placeholder card, from the shared `m.$module` page (status "Planned", phases 4, 6 and 7).
- There are no tables for conversations, messages, leads, customers, consent or opt-outs.
- There is no Dave chat, customer chat window, takeover or message history.
- No SMS or email provider is connected. Invitations make a copyable link only; password reset uses the built-in auth email.
- The only AI in the app is the feed setup helper, and it gives guidance only.

## 2. Deal desk / pencil worksheet: MISSING (placeholder page only)
- The "Deal Desk" page is "Planned" (phase 10).
- There are no tables for deals, pencils, proposals, approvals or F&I products.
- There is no payment, tax or fee calculator.
- Related existing pieces: vehicle price and MSRP, and addendum line items with totals in `src/lib/print/addendum.ts`. These are for printed stickers only, not deal maths.

## 3. Trade appraisal, payoff, equity: MISSING
- There is no page, table or code for any of these.

## 4. Lender portal, profiles, credit applications, compliance: MISSING
- The "Finance" page is "Planned" (phase 9). There are no tables for lenders, applications or rebates.
- There is no RouteOne or Dealertrack connection, and no handling of sensitive customer data (SSN, credit consent).
- The only permissions that exist are the dealership roles (owner, sales manager, consultant, inventory staff) and platform admin. There is no lender role.

## 5. Inventory feeds: WORKING foundation, provider connections not set up
- Built:
  - The Integrations page, the provider list, HTTPS CSV/JSON/XML pulls and signed webhooks.
  - Owner approval before a feed goes live, the run log, and the AI setup helper.
  - The tables behind them: `feed_sources`, `feed_runs`, `feed_source_secrets` and `feed_webhook_deliveries`.
- Current database: 1 test feed (paused) and 5 runs (succeeded, failed and skipped). All test data is synthetic.
- Pending:
  - vAuto, CDK and Tekion access is not verified.
  - Automatic 15-minute checks need publishing first.
  - SFTP is not possible on this hosting.
  - Photo import from feeds and undoing a single import are not built.

## Other working areas (for context)
- Accounts and roles, dealership isolation, invitations, password reset.
- Inventory: manual entry, CSV import, photos.
- Sticker and addendum designer with PDFs; permanent `/v/` QR links with scan counts.
- Production printing stays blocked until verified DealerIQ vehicle links are provided.

## Highest-priority missing features (suggested order)
1. Leads and customers, plus a conversation inbox with message logging and staff takeover. Everything else depends on these.
2. Dave on the server: answers about real vehicles, safely limited lead and appointment actions, with the full history logged.
3. An SMS/email provider with consent, opt-out and quiet hours. This needs your provider choice and credentials.
4. Deal desk: worksheet, multiple pencils, a tested payment/tax/fee calculator, manager approvals.
5. Trade appraisal with payoff and equity, fed into the deal.
6. Finance: lender profiles, credit applications with protected sensitive data, and audit history. Sending applications to lenders needs a RouteOne or Dealertrack agreement.
7. Appointments using the business hours already stored for each location.
