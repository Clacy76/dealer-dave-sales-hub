# DealerIQ 2.0 — November 9, 2026 launch readiness gate

**Decision: NO-GO for a customer-facing launch or production cutover.**

**Limited recommendation:** an owner-supervised, internal staging rehearsal using existing clearly labeled synthetic records only. No real customer documents, public QR distribution, external messaging or legacy replacement. A real staff pilot requires the release gates below to be cleared first.

Audit performed November 9, 2026, approximately 05:59–06:06 UTC. Monday November 9 is the owner target; local timezone was not supplied. No publication, DNS changes, production cutover, password reset, email or external message was performed. The marketing project and legacy DealerIQ were not modified.

## Evidence and boundaries

- Complete automated suite: **244 tests passed across 37 files** after staging repairs; original suite was 236. Final targeted rerun: 9/9 passed.
- Latest available preview build signal: **build OK**, November 9 at 06:05:43 UTC. No manual production build was run.
- Actual authenticated browser account: **one user with two owner memberships**. Both `/c` and `/d` screens were opened as that owner. This is **not salesperson or sales-manager role verification**.
- 19 primary authenticated routes plus import/history, handoffs, profile, map and actual lead detail opened. Primary-route smoke run had no page errors and no desktop horizontal overflow.
- Database and configuration inspection was read-only. No SQL fixture scripts were run: existing SQL tests create rows, change roles and roll back, which still exceeds a read-only audit and can invoke side effects.
- Browser verification of theme/language persistence updated the owner's appearance preferences through the existing UI, then restored English/DealerIQ/Day. It signed out that browser session. No customer record was deliberately created, edited, deleted or submitted. Normal view/audit telemetry may occur when opening pages.
- Existing customer data is **synthetic**: 4 test-named customers in Lacy Motors; 13 in QA Synthetic Motors. Their visibility is not evidence of a real-data journey.

## GO / NO-GO table

PASS below is limited to the stated scope. BLOCKED means missing configuration, evidence or approval. FAIL means a reproduced problem or code/database defect exists.

| Gate | Result | Evidence / exact reproduction |
|---|---|---|
| Signed-out protection | PASS | Open `/d/579152dc-8686-460f-be85-16e9c61a6128` without a session → `/auth?next=…`. Login form rendered. |
| Owner direct dashboard routing | PASS | Restore owner session → open `/auth`, `/app`, `/dashboard`: each lands directly at an authorized `/d/{id}` without a picker. Last-authorized dealership was QA initially; opening Lacy remembers Lacy. |
| Sidebar Dashboard, logo and refresh | PASS | Open Lacy `/d/{id}/leads` → Dashboard → `/d/{id}`; click “DealerIQ home” → same dashboard; reload stays there. |
| Actual email/password, Google and recovery delivery | BLOCKED | Managed session restoration is not a password/OAuth login. No credentials, resets or email used. Hosted provider, signup, confirmation and password-security settings were not successfully read. Owner must verify these in Users → Auth settings and approve real login/recovery tests. |
| Salesperson, sales-manager and cross-tenant role smoke | BLOCKED | Only one owner account exists. Owner access to two tenants cannot prove lower-role isolation. Need authorized accounts in an isolated test backend; do not change the owner's roles to fake this. |
| RLS/storage baseline | PASS | Every public table has RLS; four storage buckets are private. No security-definer function lacks a fixed search path. Reviewed customer/message/task/appointment policies are scoped by membership, assignment or staff role. Not comprehensive authorization certification. |
| Security-linter review | BLOCKED | 136 flags: 54 anonymous and 76 authenticated definer-execution warnings; 2 deliberately policy-less service tables; 3 mutable ordinary function paths; extension placement. Trigger functions/public token resolvers explain many flags, but exhaustive direct-call abuse testing is pending. |
| Shared-browser cache on sign-out | PASS after fix | Query cache cancels/clears before a new identity is exposed; shell sign-out cancels/clears then replaces history with `/auth`. Browser Back remained at auth and showed no protected customer. Three concrete cache-isolation tests passed. Two-user browser scenario remains blocked. |
| Production-data cleanliness | FAIL | Open Lacy dashboard/leads: `[TEST]` customers are visible. Lacy has zero vehicles. QA has all 9 vehicles (7 available, 1 sold, 1 pending). No cleanup performed; owner must approve an isolated test environment or scoped cleanup/onboarding. |
| CSV import safety | PASS unit/static only | Automated CSV validation, identity/conflict/manual-override and missing-record safety checks passed; SQL commit function reviewed. Import/import-history pages open. Actual import/rollback on a pilot dealer not executed. |
| Real inventory/feed pilot | BLOCKED | One feed is paused; no real pilot inventory. No verified provider run, reconciliation or authorized stock/arrival/options/photo sync. Do not reactivate feed as part of this gate. |
| Arbitrary HTTPS feed fetch safety | FAIL static | `safeFeedUrl` rejects literals/private-looking names but does not resolve hostname addresses. A controlled hostname resolving to a private endpoint can pass the predicate; live exploit was NOT attempted. Keep pulls off until trusted-host/egress protection is designed and tested. |
| Photo linkage / wrong-car prevention | PASS static; live BLOCKED | Public photo RPC joins same dealership/vehicle, approved and current eligible inventory. Sole approved photo is on a non-public QA vehicle; Lacy has no vehicle-linked photo fixture. Screenshots correctly label the showroom fallback “not customer inventory.” Real matched-photo verification pending. |
| QR generation and print geometry | PASS automated | QR decoder tests passed for exact destinations, general resolver and quiet zone; print geometry/size/output tests passed. Print/signage pages open. No new print job created. |
| Production QR/physical printing | BLOCKED | No print connection rows; no stable signage-origin rows; project unpublished with no custom domain. Need approved stable domain, verified destinations, actual-size printer calibration and phone scan. |
| Vehicle scan → Dave VIN/stock | BLOCKED | Resolver/available-inventory safeguards reviewed and unit tests pass; no live mapped pilot VIN/stock or legacy destination. Do not claim a complete production scan journey. |
| Generic Dave consent / scan-only behavior | PASS static; live BLOCKED | Public RPC requires affirmative consent/contact; scan alone does not create a lead. Current enabled Dave campaign is QA/test-only. No new chat/session/lead created in this audit. |
| Repeat-contact vehicle identity | FAIL static | `dave_qr_submit` validates vehicle B but dedupes the customer and retains previous `customers.vehicle_id=A`; new conversation lacks its own selected-vehicle link. In isolated staging: submit A, repeat contact selecting B, inspect handoff/spotlight. Needs inquiry-specific vehicle context; no shared-schema change made. |
| Messages / handoff | BLOCKED end-to-end | Inbox/handoff/lead-detail pages open; transcript/consent and claim guards reviewed. Actual customer submission → manager routing → salesperson claim/ack → read-back requires isolated fixtures and role accounts. Internal messages are not verified SMS/email delivery. |
| Appointments | BLOCKED full calendar | QR records an appointment request, explicitly NOT BOOKED. Manager Appointments navigation still points to a Deferred placeholder. Real availability/booking provider is not verified. Staff must confirm manually; no booked claim allowed. |
| Follow-up TASK error handling | PASS after fix, unit only | Failed task inserts now record failed rather than sent; unassigned customers do not insert tasks. Three concrete task-confirmation tests passed. No task created in shared data during audit. |
| Follow-up exclusive dispatch / duplicate tasks | FAIL static | Dispatcher increments attempts but leaves touch scheduled; a second worker can claim while the first runs. No provider idempotency or unique touch→task link. Isolated repro: delayed mock delivery, launch a second dispatcher after first claim. Must add exclusive claim/lease and idempotency before scheduled processing. |
| Automated outbound disabled | PASS configuration/source | Actual `FOLLOWUP_LIVE_SEND` is disabled; SMS/email credentials absent. Adapter requires switch plus credentials. No message sent. Do not enable while dispatcher defects remain. |
| Branded day/night/mobile navigation | PASS observed | 1280×1800 desktop and 390×844 mobile: rich colored full-width toolbar, automotive photo/tinted sidebar, compact KPIs, unified activity, collapsed secondary rows. Mobile menu Dashboard works; no overflow. Day/Night, teal palette, Spanish and reload tested with actual controls. Owner-only data was synthetic. |
| Exact Storm Buddy visual sign-off | BLOCKED | Structural pattern is present; prior saved comparison remains in `docs/branded-shell-screenshots/reference-comparison.png`. This gate did not run Storm Buddy live side-by-side. Owner aesthetic acceptance remains required; real vehicle focal image cannot be verified without pilot inventory. |
| All pages/error logs | BLOCKED complete coverage | Primary owner screens passed. Malformed `/talk/invalid` previously threw the root error page; fixed to a generic inactive-Dave fallback and rechecked with zero page errors. Two React concurrent-render recovery errors appeared in broad invalid-link/sign-out run; exact origin not isolated. Invalid stip link has no heading and needs accessible-state review. Not every dynamic deal/vehicle/provider page was exercised. |
| Push/native alerts/voice | BLOCKED, not working | In-app alerts only. No verified service worker/device subscription/native wrapper/APNs/FCM or speech key. No lock-screen/push delivery tested. Keep unavailable; do not advertise phone push/voice. |
| Credit/e-sign/marketing OAuth/verification | PASS unavailable guards, static | Credit lender UI says switched off; paperwork transitions require a verified provider; marketing settings say disconnected/manual; employer/landlord approval is human sign-off, not outreach. No integration or successful send/sign claimed. |
| Customer stipulation-document intake | FAIL | Deployed `stip_portal_view` returns customer/stip fields for revoked/expired/completed tokens. Upload parses unauthenticated multipart. Hard received-byte cap now rejects >10 MB + multipart allowance with 413, including headerless unit test; pre-body authorization/rate limiting still pending. No verified malware-scanning provider. Exclude document collection entirely from pilot. |
| Privacy policy/terms | FAIL | `/privacy` and `/terms` return 404 in this app. Separate marketing project has dealer subscription `/terms`, not proof of a privacy notice covering this CRM, AI, customer submissions and document sharing. Owner/legal review required; no invented legal policy added. |
| Hosting/custom domain | BLOCKED | Domain-status tool confirms unpublished, no connected custom domains. No DNS action. Hosting at the final URL and production auth redirects cannot be validated before separately approved publication. |
| Backups/recovery | BLOCKED evidence | Cloud documentation: daily DB snapshots, roughly 14 days, no point-in-time recovery; storage files excluded. No tool reads actual backup inventory. Owner must record latest UTC snapshot and storage backup plan; no restore/export triggered. |
| Monitoring/operational owner | BLOCKED | Database up, memory 60%, disk 17%, connections 17/60, no exhaustion alert. One DB error in last 24h (aggregate; audit query errors can contribute). No verified persistent error-alert/uptime/on-call arrangement. Preview telemetry is not launch monitoring. |
| Marketing-site coordination | PASS read-only identification | Inspected project `489cde3d-d4b7-4ad0-9e26-add77d713138`, named **DealerIQ**, snapshot commit `9225472f`. Separate site owns pricing/dealer subscription terms/onboarding. No shared auth/tenant provisioning, launch CTA destination, privacy coverage or public claim consistency verified. No files changed there. |

## Critical blockers and owner decisions

1. **Keep public launch/cutover on hold.** Decide internal rehearsal versus real-data pilot, named dealership/staff scope and rollback owner. Hiline/VW pilot inventory/legacy URL exports are not supplied here.
2. **Authorize isolated role fixtures**: two dealerships, owner/manager, two consultants with separate assigned leads; directly test REST/RPC/server actions across tenant and assignment boundaries. Existing owner test is insufficient.
3. **Resolve test contamination** deliberately. Do not delete records blindly or migrate legacy data. Use a reviewed isolated environment or owner-approved narrowly scoped cleanup/onboarding.
4. **Repair data/scheduling defects** before public Dave/follow-up: inquiry-specific vehicle link, exclusive dispatch + task idempotency, feed network policy. Shared backend migrations were deliberately not applied during this read-only gate.
5. **No sensitive uploads** until revoked-link disclosure, pre-body authorization/limits, malware pipeline, retention/storage recovery and legal policy are cleared. Upload cap repair alone does not make documents launch-ready.
6. **Approve legal content**: CRM privacy notice/terms, customer consent language, AI disclosure, subprocessors, retention/deletion, sharing and contact channel. Coordinate review with the separate marketing site; its subscription agreement is not a substitute.
7. **Choose stable pilot URL** and verify auth redirect/provider settings, recovery email, phone/physical print QA only after a separate publish approval. No legacy domain replacement in this gate.
8. **Record recovery/monitoring evidence**: latest snapshot UTC, storage backup procedure, authorized isolated recovery drill, named incident owner, error/uptime alerts and rollback procedure.

## Restricted pilot boundary

**Allowed now:** internal staging rehearsal with existing synthetic records; owner navigation, CSV preview without commit, TEST design preview, reading scoped leads/tasks, visual checks.

**Not cleared:** real customer capture, sensitive document uploads, real public QR printing/scans, automated feed runs, concurrent follow-up processing, any outbound messages, push/voice, credit apps, e-sign, verification, social publishing, HarborShield document deposit, native app or legacy replacement.

**Possible first real pilot after clearance:** 1 named dealership, 1 manager + 2 consultants, 10 verified vehicles, manual CSV intake, independently verified vehicle photos/destinations, internal CRM/handoff/manual tasks only. Run phone scans and actual-size prints under supervision. A customer-facing QR/Dave pilot additionally requires fixed inquiry linkage, reviewed consent/privacy, production-safe inventory freshness and successful full role journey. No automatic sends or sensitive uploads in that limited pilot.

## Staging repairs and changed files

- `src/lib/auth.tsx`, new `auth-cache.ts/test`: cancel/clear cache before auth principal changes; avoid stale startup-session overwrite.
- `src/components/WorkspaceShell.tsx`: ordered cache teardown and history-replacing sign-out.
- `src/lib/followup/followup.functions.ts`, new `call-task.ts/test`: confirmed task-insert outcome; remove unsafe assertions on provider/preview.
- `src/routes/api/public/stips/upload.ts`, new `src/lib/stips/bounded-body.ts/test`: received-byte cap before multipart parsing.
- `src/routes/invite.$token.tsx`: noindex/nofollow and no-referrer metadata.
- `src/routes/talk.$token.tsx`: invalid token safe fallback; noindex/nofollow/no-referrer.
- `AGENTS.md`, `roadmap.md`, this audit and screenshots: verification/architecture records.

No schema, backend configuration, domain, marketing-site code or legacy code changed. No new production routes were added. All existing content routes were inspected for metadata by inventory/source audit; incomplete multilingual labels remain honestly partial, not a full-language claim.

## Screenshots / reproduction package

Screenshots in `docs/launch-readiness/screenshots/`: desktop owner Day/Night; mobile Day/Night/menu; consultant surface viewed as owner; leads/detail/settings/integrations; sign-out; repaired invalid Dave link. Before and after staging repair captures show the same branded layout; this gate did not redesign the shell.

Repeat browser checks from `http://localhost:8080`: `/auth`, `/app`, `/dashboard`, `/d/{authorizedId}`, `/c/{authorizedId}`, shared leads/detail, inventory/import/history, print, signage, conversations, follow-up, deals, settings, integrations, lenders, Dave Studio, marketing, stips, consultant notifications/handoffs/profile/map. Use authorized test account sessions, never hardcoded credentials. Screenshots include labeled synthetic data only.