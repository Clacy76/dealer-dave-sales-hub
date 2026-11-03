# Original DealerIQ CRM → Phase Gap Checklist

Source: a written description of sampled frames from Curtis's recording, not the recording itself. Screens seen in the original app don't show that those features work. Nothing here gets rebuilt, duplicated, published, or moved to another domain.

Status labels: **Working** (built and tested in this project) / **Needs Configuration** / **Blocked** / **Planned**.

## Approved priority pivot — Inventory & Print Portal
Preserve Phases 1/2. Defer CRM/Dave/customer sales rebuild: existing DealerIQ already supplies those workflows. This portal stores a local inventory copy and independent templates; no write-back or competing inventory master.
- Next milestone: trusted dealer-scoped original DealerIQ destinations; versioned visual sticker editor; physical Letter layouts; PDF and QR downloads; exact snapshot print/reprint history.
- Production QR destination is the existing exact DealerIQ vehicle URL, not a reserved portal token. Unmapped/conflicting routes block production exports; synthetic proofs are TEST watermarked.
- Needs Configuration: real original vehicle QR/export mapping, trusted dealer origin/path details, authorized sync interface. No automatic source adapter or independent ownership/phone-scan verification is claimed.
- Original phase references below are retained as deferred scope, not deleted or newly working.

### Print milestone evidence (2026-11-03)
- **Working, synthetic workflow tested:** save draft v1, publish v2, select/revert v1, bulk TEST PDF, two-page Letter PDF with start label 5, single TEST PNG/SVG, original snapshot reprint. Exact snapshot equality checked. No runtime errors in the signed-in browser run.
- **Working safeguards tested:** production request with unmapped vehicle rejected by the server; foreign vehicle rejected; invalid start rejected; foreign dealership print history invisible. 17 unit/routing tests pass, including unsafe URL rules, conflicting/cross-dealer mappings, stale destination eligibility and pagination.
- **Software QR verification:** all four QR codes decoded from the actual generated PDF; exported PNG decoded to its exact synthetic target. Unit QR decode checks the same configured synthetic external URL at two output sizes. This is not a phone-scan or physical-printer test.
- **Needs Configuration / not verified:** real existing DealerIQ vehicle QR/export and origin/path/dealer identity, general Dave link, authorized sync. Production export with a real mapping is deliberately not tested. Network/ownership checks and physical calibration remain unverified.
- **Limitations:** bounded numeric positioning rather than drag/resize; fixed approved template photo rather than per-vehicle photo automation; lower-role accounts not exercised end-to-end. History records export requests, not confirmed paper output. Avery preset absent until exact measurements are verified.

## What exists today
- **Working (Phase 1):** sign-in, platform admin role, dealership creation, locations, roles kept per dealership (Owner, Sales Manager, Consultant, Inventory/Printing), email invitations, deactivating staff while keeping their history, audit events, dealership and consultant workspaces. Database checks confirmed that one dealership can't see another's data.
- **Working (Phase 2, inventory):** vehicles with permanent IDs and reserved public tokens, VIN/stock identity, photo cards and list view, search/filters/sort, add/edit/detail, private photo upload with ordering and "approved for public" flag, CSV column mapping, preview, validation, downloadable row errors, safe repeatable imports, import history, conflict review, manual overrides kept on re-import, missing-vehicle review (never auto-deleted or auto-sold). Verified by unit tests, a rolled-back database test (13 checks) and a signed-in browser run with made-up data.
- **Planned:** every other area appears in the menus only as an honest "Scheduled for Phase N" placeholder.
- **Academy (dd897f60…):** I checked it as a code reference only. Its CSV/JSON feed parser can be reused. We won't reuse its rule that deletes vehicles missing from a feed. No QR generator in Academy; the "Core Key" QR is **KoreKey in HomeGuide AI** (6af92c0f…) and Phase 3 reuses its approach (QR to a permanent public page, PNG download). Its database is not shared.

## Feature-to-phase checklist

| # | Original screen / capability | Phase | Status | Notes / gap |
|---|---|---|---|---|
| 1 | Top menu (Dashboard, Vehicles, Leads, Finance, Analytics, Admin) | 1 | Partial | Menu works by role. Missing: global search (P6) and notifications (P7) |
| 2a | Vehicle photo cards, filters, search, edit vehicle | 2 | Working | Card + list views, status/condition/make filters, sort |
| 2b | Photo gallery and photo management | 2 | Working | Private bucket, per-dealership rules; reorder, approve, delete. Public display of approved photos ships with P3 pages |
| 2c | Manual entry, CSV import with column mapping | 2 | Working | New parser using Academy-style header aliases; Academy's delete-missing rule not reused |
| 2d | Permanent QR, bulk print, public vehicle page | 3 | Planned | Reuse KoreKey (HomeGuide AI) QR approach; public tokens already reserved per vehicle |
| 3a | Dealership overview summaries | 1 / 12 | Partial | Today's dashboard shows team/setup only. Figures come from real records as modules go live |
| 3b | Leads table, statuses, actions | 6 | Planned | |
| 3c | AI conversation opened from a lead | 4 / 6 | Planned | |
| 4 | D.A.I.V.E. Analytics | 4 (data) / 12 (reports) | Planned | Define real metrics: conversations, leads captured, appointments set, handoffs, response time. Never copy the example numbers from the screens |
| 5a | Scheduled HTTPS/FTP/SFTP feed | 2 | Needs Configuration | Needs a real dealer feed and login details. SFTP may not work on our server platform and must be checked first. If it doesn't, use HTTPS feed URL or upload |
| 5b | Manual sync, run history, errors | 2 | Working (CSV upload) | Repeatable imports; failed/empty/partial files change nothing; complete-list omissions flagged for review only |
| 6 | Conversation Flow Manager (steps, responses, controls) | 8 | Planned | Saved versions, approval checkpoints, staff takeover |
| 7a | Credit applications (create, list, analytics) | 9 | Planned / Blocked for submitting | Sensitive data stays separate and restricted. Sending to real lenders needs a provider (P11) |
| 7b | Lender management | 9 | Planned | |
| 7c | Rebate management | 9 | Planned | Rebate records with eligibility and start/end dates, an approval that links to a deal, and an audit trail. No made-up incentives |
| 8a | Deal Desk: customer, vehicle, notes, 7-stage tracker | 10 | Planned | Matches the road-to-a-sale stages in the spec |
| 8b | Payment structure, finance/lease, down payment, term/APR, warranty/GAP/accessories, term comparison | 9 (calculations) / 10 (desk) | Planned | Calculations checked by automated tests; each proposal saved as a version |
| 8c | Proposal, F&I menu, email proposal | 10 | Planned | |
| 8d | Finance submission, contract/e-sign | 11 | Blocked | Needs real lender and e-sign providers. Shows provider state honestly |
| 8e | Manager approval | 10 | Planned | Explicit approval records |
| 8f | Dave panel in the deal | 4 / 10 | Planned | No sensitive customer data in ordinary chat |
| 8g | "Test customer" button | 10 | Planned | Decision: an isolated synthetic demo workflow, never real customer actions |
| 9a | Staff list, edit, permissions | 1 | Working (list/roles/deactivate) | Missing: profile photo card grid |
| 9b | Staff QR, digital card, badge, referral tracking | 5 | Planned | |
| 9c | Handing a departing consultant's leads to someone else | 5 / 6 | Planned | Deactivation already keeps history (Working). Lead reassignment comes with P6 |
| 10a | Dave Behavior: master system prompt, communication style | 4 / 8 | Planned | Admin-only. Prompts saved as versions |
| 10b | Quick Prompts, Lead Management/qualification, Finance Defaults | 4 / 6 / 9 | Planned | |
| 10c | API keys, AI Bot, Crew AI | 4 / 12 | Planned | Keys stay on the server only. Lovable AI is the default. "Crew AI" maps to the P12 specialist workforce |
| 10d | Voice settings | 12 | Planned / Needs Configuration | Needs a voice provider |
| 10e | Webhook/CRM setup, analytics export | 11 / 12 | Needs Configuration | Health is checked live, never just a "Ready" label |
| 11a | Follow-up master switch, channels, auto-enroll, timing, status | 7 | Planned | Background jobs, consent/opt-out/quiet hours checked on every send, paused during staff takeover, no double sends, delivery results |
| 11b | Email channel | 7 | Needs Configuration | Needs an email sending domain |
| 11c | SMS channel | 7 | Needs Configuration | Needs an SMS provider and number |
| 11d | WhatsApp / push | 7 | Planned (shown as Coming Soon) | |
| D | Dave core: bilingual, exact-vehicle answers, live search, customer memory | 4 | Planned | Depends on P2 inventory |
| D | Dave website widget with consultant referral context | 4 / 5 | Planned | Embed script and a public, rate-limited endpoint |
| D | Dave lead/appointment/deal actions, road-to-sale guidance | 6 / 10 | Planned | Customer-facing Dave executes explicitly scoped lead/appointment actions for one dealership without a staff login (server-side, rate-limited, no open public writes across tenants). Privileged finance actions stay approval-controlled |
| D | Academy sales-process content for Dave | 8 | Needs Configuration | Needs an authorized Academy interface (API/export). The database is not shared |

## Recommended next steps (in order)
1. **Update the roadmap:** add this checklist to the project's roadmap file and refine the placeholder descriptions so each menu item matches what was observed (rebates under Finance P9, Flow Manager P8, follow-up channels P7). No feature gets marked Working.
2. **Phase 2, inventory (done, CSV/manual):** vehicles table with permanent IDs, photo storage, manual entry and edit form, photo-card grid with filters, CSV import with column mapping, import runs with history and errors, safe re-imports (missing vehicles marked, not deleted), and tests for the import rules. FTP/SFTP is marked Needs Configuration until a real feed is supplied.
3. **Current print milestone:** exact existing DealerIQ destinations, independent versioned templates, single/bulk exports, physical-size preview and snapshot reprints.
4. **Deferred:** second public vehicle pages, Dave, website widget and CRM rebuild; existing DealerIQ remains the sales destination.
5. Review any later CRM phases separately; do not resume them automatically.

## Open questions for Curtis
- Which scheduled feed comes first (HTTPS, FTP or SFTP), with a sample and credentials? CSV upload already works, so this does not block anything.
- Which SMS and email providers? Needed for Phase 7 only.

## Technical notes
- New tables follow the existing setup: per-dealership access rules using the existing helper checks; table permissions granted in the same change; sensitive finance fields in separate, restricted tables.
- Server-only secrets for integrations; provider status comes from live checks.
- Payment math sits in a pure module with tests.
