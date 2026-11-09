# DealerIQ 2.0 Capability Manual and Test Audit (read-only)
Date: Mon Nov 9 2026, 08:18 UTC. Staging preview only. Nothing published, no data changed, no messages sent, nothing printed.

## 1. How this was checked
- Full test suite: **56 files, 345 tests, all passed** (`bunx vitest run`, 23.8s).
- Database: read-only row counts (below). No writes.
- Screenshots: signed in as the owner account (owner of Lacy Motors and QA Synthetic Motors, plus platform admin), viewing QA Synthetic Motors. 35 pages captured, **0 page errors**. Navigation only, no clicks that change anything.
- Status labels come from code (`src/lib/modules.ts`, `src/lib/release-gates.ts`), tests and this audit's screenshots.

## 2. Data on hand (read-only counts)
Dealerships 2 (Lacy Motors: 0 vehicles; QA Synthetic Motors (test data): 9) · vehicles 9 · photos 6 (test colour swatches, not real cars) · customers 17 · conversations 17 / messages 100 · deals 3 · appointments 2 · tasks 3 · feed sources 1 · import runs 5 · memberships 2 · platform admins 1 · marketing posts 1 · print jobs 10 · business cards 1 · Dave QR chats 8 · follow-up touches 31 (unsent) · signage signs 7 · stip links 1 · audit events 184.
No Volkswagen of Richardson or HiLine Motors tenant exists. Uploaded sample CSV is not imported.

## 3. Page inventory (routes, nav labels, screenshot)
Dealership workspace `/d/$id` (sidebar label → route → file in `docs/capability-audit/screenshots/`):
| Nav label | Route | Screenshot |
|---|---|---|
| Dashboard | /d/$id | 01-dealer-dashboard.png, 40-mobile-dashboard.png |
| AI Team | /d/$id/ai-team | 30-ai-team.png |
| Leads | /d/$id/leads, /leads/$customerId | 08-leads-list.png, 09-lead-detail.png |
| Conversations | /d/$id/conversations | 10-conversations.png |
| Deal Desk | /d/$id/deals, /deals/$dealId | 12-deals.png, 13-deal-detail.png |
| Inventory | /d/$id/inventory, /$vehicleId, /import, /imports, /new | 04, 05, 06, 07 (new not captured) |
| Inventory & Print | /d/$id/print | 14-print-qr.png |
| Stipulations | /d/$id/stips | 25-stips.png |
| Lenders | /d/$id/lenders | 26-lenders.png |
| Dave Agent Studio | /d/$id/dave | 11-dave-studio.png |
| Dave Follow-Up | /d/$id/follow-up | 22-follow-up.png |
| Marketing | /d/$id/marketing | 23-marketing.png |
| HarborShield 360 | /d/$id/harborshield | 27-harborshield.png |
| Alert Routing | /d/$id/alerts | 24-alerts.png |
| Appointments (DEFERRED) | /d/$id/m/appointments | placeholder, not captured |
| Sales Team | /d/$id/team | 18-team.png |
| My Card & Profile | /c/$id/profile | 33-profile-card.png |
| Reports (P12) | /d/$id/m/reports | placeholder, not captured |
| Integrations | /d/$id/integrations | 28-integrations.png |
| Settings | /d/$id/settings | 16-settings.png |
| Owner Admin | /d/$id/admin | 17-dealer-admin.png |
| (unlisted) Demo Inventory Manager | /d/$id/demo | 21-demo-sandbox.png |
| (unlisted) Activity history | /d/$id/activity | 29-activity.png |
| Signage | /d/$id/signage | 15-signage.png |

Consultant workspace `/c/$id`: Home 02, Full workspace 03, Handoffs 31, Opportunity Map 32, Customer Activity 34, Inventory, Marketing, AI Team, module placeholders `/c/$id/m/$module`.
Platform: `/super-admin` (19, Corporate control center). `/admin` redirects to `/super-admin` (20 shows the redirect).
Public pages (need real tokens; **not captured** to avoid touching live tokens): `/v/$token` vehicle QR, `/g/$token` general QR, `/card/$token`, `/talk/$token` Dave QR chat, `/stips/$token`, `/hs36/$token`, `/invite/$token`. Also `/auth`, `/privacy`, `/terms`, `/policies`, `/reset-password` (not captured).

## 4. Feature status
Legend: WORKING (tested + seen) · UNTESTED (built, not exercised end to end) · PARTIAL · PLACEHOLDER · NOT BUILT · BLOCKED.

### Dave (customer-facing sales agent)
| Capability | Status | Evidence / limits |
|---|---|---|
| Persona + inventory Q&A in Agent Studio | WORKING (sandbox) | 11-dave-studio; reads RLS-visible vehicles only. AI Team card says "Needs setup". |
| QR chat `/talk/$token` | BLOCKED | `CUSTOMER_QR_SUBMISSION_ENABLED=false`; 8 historical test chats exist. |
| Lead capture from QR | BLOCKED | Same gate; repeat-vehicle fix in tests. |
| Appointments by Dave | PARTIAL | Appointment records exist (2); no calendar/conflict checks. |
| Handoff to human | WORKING | Claim/acknowledge flow, trigger-written; 8 customers waiting shown on dashboard. |
| Follow-up cadences | BLOCKED (send) | Built; `FOLLOWUP_DISPATCH_ENABLED=false`, no SMS/email provider. |
| Voice | NOT BUILT | Dictation only on internal assistant. |
| Trade, payments (deal tool) | WORKING (estimates) | New pencils from term/down/APR; math tested. |
| Credit applications / lender submission | BLOCKED | No compliant provider; `integration_status` can never be live. |
| F&I menus, lease | NOT BUILT | |
| Service journeys | PARTIAL | Test service QR chats exist; no service scheduling. |
| Multilingual | WORKING (tests) | 8 languages. |
| Website embed | UNTESTED | Public launch paused. |

### Internal Executive Assistant and other agents
| Capability | Status | Evidence / limits |
|---|---|---|
| Top-of-dashboard card, portrait, name "Your Assistant" | WORKING | 01-dealer-dashboard. |
| Read tools (find vehicle, Dave customers, appointments, pipeline) | WORKING | executive tests; server-side role check. |
| Facebook ad draft with stored price/photo | WORKING (draft only) | No Meta posting. |
| Add lead | BLOCKED | Preview only, confirm disabled until isolated staging. |
| Lead-aware "Ask Your Assistant" | WORKING | Floating button seen. |
| Dealer rename / portrait / greeting | BLOCKED | Needs approved settings field. |
| Mic dictation | PARTIAL | Controls tested; real speech recognition not verified. |
| Attention glow + count | WORKING | Red ring, "12 unresolved" visible. |
| Speech bubbles | WORKING | Grounded bubble visible; dealer-wide tone blocked. |
| Snooze for unresolved items | BLOCKED | |
| Closer, Relay, Desk, Marketing agents | WORKING (chat, confirm-before-act) | 30-ai-team. Dave Follow-Up agent Disabled. |

### CRM
Leads WORKING · Lead detail WORKING · Conversations PARTIAL (no SMS/email) · Handoffs WORKING · Tasks WORKING (My Day) · Appointments PARTIAL/DEFERRED · Deal Desk WORKING (estimates, manager approval) · Deal paperwork PARTIAL (status only) · Stipulations PARTIAL (public portal BLOCKED) · Lenders WORKING (profiles) · Alerts WORKING · Opportunity Map WORKING · Activity/audit WORKING (184 events) · Reports PLACEHOLDER.

### Inventory, QR, printing
CSV import with mapping + integrity advisories WORKING · Import history WORKING · Manual add UNTESTED this audit · Vehicle photos PARTIAL (no real photos; spotlight shows "Photo unavailable" correctly) · Live feeds BLOCKED (`LIVE_FEED_INGESTION_ENABLED=false`, no SFTP, SSRF egress unverified) · HiLine DealerSync receipt NOT VERIFIED · Vehicle QR resolver UNTESTED this audit · Stickers/print designer + PDF WORKING for TEST proofs; production printing needs verified destinations · Signage/general QR WORKING (7 signs) · Demo Inventory Manager WORKING (browser-only, 14 fictional cars).

### People, admin, other
Sales Team / invitations WORKING · Owner Admin WORKING · Corporate super admin WORKING (page loads; production MFA not enforced) · Digital card WORKING · Academy PARTIAL (deep links only, no progress) · Marketing studio PARTIAL (drafts/approval; no channel publishing) · HarborShield PARTIAL (no provider) · Billing NOT BUILT · Theme/colours WORKING (7 presets; custom picker queued) · Legal pages DRAFT (need lawyer review) · Contact consent PARTIAL (captured; dispatch off).

## 5. Queued vs verified
Queued, not built: custom colour picker (asked today), dealer assistant rename/portrait/voice, snooze, lead creation from assistant, full voice, billing, reports, team calendar, F&I/lease.
Verified this audit: all 35 screenshots, 345 passing tests, data counts above.

## 6. Launch blockers
P0: shared backend holds test and real tenants together, with no isolated staging · remediation SQL in `docs/remediation` not applied · public stip portal, QR chat, follow-up sending and live feeds hard-off · HiLine file receipt unverified · VW Richardson signed permission and window not received.
P1: no SMS/email provider · no real vehicle photos · production MFA for super admin · legal drafts unreviewed · feed network egress allowlist.
P2: credit provider · billing · reports · appointment calendar.

## 7. Next actions
1. Approve an isolated staging backend, then validate and apply remediation SQL.
2. Get DealerSync/HiLine receiver evidence; get VW signed permission and a confirmed three-hour window.
3. Pick and approve an SMS/email provider; then re-test follow-up and QR chat gates.
4. Legal review of privacy/terms/consent.
5. Import a real dealer CSV with real photos into an isolated tenant and re-run this audit.

## 8. Not captured / not verified
Public token pages, `/inventory/new`, Appointments and Reports placeholders, an open assistant chat (sending would create a stored thread), real microphone, security linter (not re-run this audit).
