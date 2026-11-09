# DealerIQ Platform Roadmap

## Grounded assistant bubbles
- [x] Grounded personality templates, portrait-anchored single bubble, event signature dedupe, five-minute cooldown, 14-second readable fade and polite announcement.
- [x] Personal browser bubble tone/quiet hours/mute/one-hour snooze; typing/dialog/dictation/media suppress bubbles without resolving work. Signed-in real handoff bubble click/reload/mute/mobile verified; 21 tests passed.
- [ ] BLOCKED dealer-wide owner tone persistence pending approved isolated settings; browser-only preferences do not sync across devices. Optional LLM rewriting omitted. External calls cannot be detected; existing app dictation/media is suppressed.

## Persistent assistant attention
- [x] Real authorized tasks, handoff queue and scheduled submitted review records; stable deduplicated priorities and compact persistent static ring/count.
- [x] Owner signed-in opening/reload preserved final 12 unresolved records, actionable conversation link worked, desktop/mobile/dark inspected; 18 tests cover resolution/reassignment/isolation, preview build OK.
- [ ] BLOCKED per-record snooze, distinct test-drive confirmation and missing task-completion audit: no existing safe policy/schema; shared-backend changes prohibited. Real completion writes not exercised against shared records.

## Top assistant and dictation
- [x] Compact top card beside KPIs, before vehicle on mobile; shorter spotlight, existing authorized execution and full chat without navigation.
- [x] Browser dictation with permission/errors/interim/stop/cancel, typed fallback, and explicit full voice unavailable label.
- [x] Signed-in owner inventory lookup, desktop/mobile screenshots, controlled speech UI lifecycle and 14 tests passed; no runtime errors.
- [ ] BLOCKED dealer name/portrait/greeting/voice persistence: no safe existing fields or approved isolated staging migration. Real microphone/audio recognition service not verifiable in headless tests; full conversational voice not connected.

## Named internal assistant UX
- [x] Inspected live columns/policies and settings: no safe dealership name storage. Centralized Your Assistant default across dashboard/lead/chat/prompts/alerts; removed chooser without removing specialists.
- [x] Sandbox lead top-right button opens actual authorized lead summary and handoff status; real summarize reply, dashboard/mobile screenshots inspected, 20 tests passed, build OK; no customer action confirmed.
- [ ] BLOCKED dealership rename persistence: approved dedicated field and owner/admin authorization needed; no unrelated Dave/branding/profile setting repurposed and no shared migration applied. Per-user nickname not added.

## Supplied test inventory verification
- [x] Read-only upload/database comparison: 813-byte 10-row file not imported; QA 9 older vehicles / Lacy 0; no duplicate identities or wrong-tenant joins.
- [x] Verified eight sample VIN checksum failures and one year-code mismatch, absent photo/condition/availability/tenant fields; added non-mutating CSV advisories + tests.
- [x] Owner CSV preview, exact Honda placeholder, Dave eight-unsold-vehicle selector and local TEST QR proof decoded; 46 tests passed, no import/chat/export/public QR/outbound.
- [ ] BLOCKED activation: approved isolated TEST destination, exact photo provenance and confirmed identity/availability data; production QR/feed/security/legal gates remain unchanged.

## Single Executive Assistant MVP
- [x] Replaced both dashboard avatar rows with one employee-facing portrait/composer, real read-only previews and secondary specialist tools; Dave stays customer-facing.
- [x] Typed registry: inventory/activity/appointments/customer-pipeline reads, exact-vehicle factual Facebook draft, lead preview, follow-up/scheduling/QR review links. Read-only polling opens an actual Dave-sourced waiting conversation directly.
- [x] Signed-in owner exercised inventory, QA Honda price/placeholder ad preview, marketing review, actual inbox selection, lead preview with disabled commit, appointments/pipeline/outbound denial; Day/Night/mobile inspected, zero customer mutations/runtime errors.
- [ ] BLOCKED: isolated database approval and atomic audited idempotent RPC for confirmed lead writes; existing inline lead workflow is non-atomic and cannot be reused safely. No shared schema change applied.
- [ ] BLOCKED: corporate enable/disable, entitlements, enforced quotas/spend and dedicated salesperson/manager/cross-tenant accounts for live role testing; provider publication/voice/outbound remain unverified/off.

## Compact spotlight for AI team balance
- [x] Inspected sample-inventory.csv read-only: 10 rows, unique VIN/stock, no images/availability/dealer column; no import performed.
- [x] Reduced photo height exactly one third (348px → 232px at test desktop), tightened details spacing/headline; full spotlight 586px → 458px with accessible controls preserved.
- [x] Loaded desktop/mobile Day/Night and AI portrait access checked; fixed mobile min-content overflow, ten tests and build OK. Workforce artwork remains reference, no unbuilt agents enabled.

## Visible dashboard AI portraits
- [x] Replaced dashboard text grid with always-visible full-width portrait row immediately after spotlight, fictional illustrated identities, larger Dave first, direct tool links and mobile horizontal scroll.
- [x] Verified all five owner portrait actions, three correct assistant selections, Dave Studio, marketing workspace, loaded Day/Night/mobile screenshots, anonymous denial, no overflow/runtime errors; 13 tests and build OK, no publish.

## AI Team discovery and safe management
- [x] Persistent AI Team entry below Dashboard and one glossy, pinstriped section below spotlight; shared assistant and real studios reused.
- [x] Role-scoped /d/$dealershipId/ai-team and /c/$dealershipId/ai-team; existing Dave/marketing/follow-up links, corporate AI oversight tab and explicit usage/entitlement blockers.
- [x] Three assistant replies verified as owner, Dave direct access, mobile sidebar and anonymous denial; Day/Night/mobile screenshots, 19 tests and build OK. No customer mutations or publication.
- [ ] BLOCKED full management: isolated audited enable/disable, entitlements and quota/spend schema; dedicated salesperson/manager/cross-tenant accounts for live authorization checks. Corporate oversight is read-only, no metering invented.

## Matching glass toolbar
- [x] Applied palette-tinted translucent upper toolbar with restrained reflection, backdrop blur and readable white labels; curved edges preserved, opaque accessibility fallback.
- [x] Verified signed-in green/blue Day/Night, mobile and scroll at owner viewport; Colors control works, no overflow/runtime errors, ten appearance tests pass, build OK; no publish.

## Curved chrome continuity
- [x] Lightened sidebar photo tint for a glass-like view of the car while retaining readable white labels and subtle text shadow.
- [x] Compared uploaded Storm Buddy screenshots; adapted sweeping sidebar silhouette and seamless toolbar join, including mobile.
- [x] Replaced stepped joins with continuous curved paired ribbon and matching 4px main band; removed duplicate sidebar logo bar.
- [x] Verified green/blue Day/Night at 1334×855 and mobile menu/reduced-motion; no overflow/runtime errors, ten appearance tests pass, build OK. No publish.

## Two-tone toolbar pinstripe refinement
- [x] Inspected Storm Buddy source: inset light/deep edges and continuous accent/deep/glow lower ribbon; adapted to requested 3px upper/2px lower internal pinstripes on toolbar/sidebar brand only.
- [x] Verified green/blue Day/Night screenshots, mobile sidebar/reduced-motion, actual color-picker and all seven derived palette edges; ten appearance tests pass, build OK; docs/toolbar-pinstripes. No publication.

## Automotive paint sheen — visual refinement only
- [x] Added palette-token static tonal sheen to toolbar/sidebar/active nav, primary buttons, panel headers and KPI accents; preserved photo canvas and contrast.
- [x] Visually verified signed-in green/blue Day/Night desktop and green mobile/reduced-motion; all seven palettes produce derived gradients, no mobile overflow/runtime errors, panel toggle works, ten appearance tests pass. Screenshots docs/automotive-finish/screenshots; no publication or data/legacy changes.

## Two-tier admin controls and legal disclosure staging
- [x] Inspected live roles/RLS and existing admin/billing/AI/agreements; shared-backend boundary and staged migration design in docs/remediation/admin-disclosures-migration-plan.md. Strict sales assignment/manager settings gaps documented.
- [x] Reused /admin via /super-admin alias; fresh server platform-role verified read-only directory/audit metadata, production-built handler aal2 guard, owner/manager tool navigation and denied new mutations.
- [x] Fourteen versioned legal review draft sections, unchecked affirmative and separate SMS/call/email local previews, privacy/terms/admin/invitation/QR pre-chat links; no durable consent or final legal claim.
- [x] 13 targeted tests pass; signed-in corporate/owner/tool-link/legacy alias and anonymous denial, local versioned acknowledgment/mobile verified; screenshots docs/admin-disclosures/screenshots, build OK.
- [ ] BLOCKED full administration: isolated lifecycle/entitlement/quotas/support/policy-audit migrations, strict role enforcement and accounts, global MFA/enrollment, actual provider metering/commercial/legal approval. No shared migrations or customer mutations, no publication.

## DealerSync recording mapping correction
- [x] Inspected 2.0 schema/transports; New/Used→condition, explicit status normalization, unsupported/missing saved mapping rejection; 40 targeted tests and signed-in owner synthetic preview (zero writes) pass, build OK. Demo unchanged.
- [x] Recording/settings separated from receipt; docs/onboarding/dealersync-mapping-correction.md lists exact targets, SFTP blocked, raw feed archive absent, unknown default-availability risk and required 29-column/status/receiver evidence. Mounted recording is 34.30s, not owner-described 82s.
- [ ] BLOCKED real shadow import: receiver-confirmed file bytes, complete authorized mapping/sample including availability semantics, isolated tenant/security and explicit import approval. No live status/legacy SQL changed.

## Parallel demo completion and Hiline shadow-feed preparation
- [x] Owner verified 14 browser-only vehicles, QR/Dave/consent/lead/handoff/appointment/spotlight/reload/reset; three matching fictional owned assets, Honda placeholder, forced broken-image fallback, Day/Night/mobile evidence; no business writes.
- [x] Inspected legacy/Academy snapshots and safe backend aggregate counts read-only; no Hiline runtime configuration found. Implemented offline same-dealer count/VIN/stock/price/status/photo comparison CLI plus six tests; shadow plan and gaps in docs/onboarding/hiline-shadow-migration.md. Never rerouted legacy.
- [ ] BLOCKED live Hiline shadow: actual integration location/config/export/authorization, isolated backend, approved egress, photo/options mapping and remediation/role/legal/recovery gates. Browser demo is available now; shared seeding remains blocked.

## Volkswagen of Richardson controlled onboarding — November 10/11 target, Wednesday preferred
- [x] Prepared staging permission checklist, secure intake, 180 individually numbered minute slots, mapping limits, reconciliation/recovery record and ten-real-vehicle QR/Dave/consent/handoff gates; docs/onboarding/volkswagen-richardson*.md. Historical readiness claims marked superseded.
- [ ] BLOCKED activation: signed permission, named dealer contacts, exact provider/source/scope, secure credentials and confirmed access window; isolated staging and critical technical release gates must pass separately. No dealer access/publication/data creation authorized.

## Browser-isolated Demo Inventory Manager
- [x] Owner-only browser/session demo with 12 invalid DEMO IDs, QR/Dave/consent/lead/handoff/appointment simulations and reset; no backend writes.
- [x] Owner full flow/reload/reset and zero mutation requests verified; mobile/screenshots inspected; 282 tests pass, QR decodes to demo.invalid. Shared counts unchanged. Live activation/real model photos blocked; docs/demo-inventory-manager.md.

## Exact Honda spotlight photo diagnosis
- [x] Verified Honda T100 is a CSV synthetic fixture; stored 400×300 JPEGs load HTTP 200 but are solid-color swatches, not real Honda photos.
- [x] Exact scoped approved-photo policy, loading/expiry refresh/bounded error recovery and TEST Photo unavailable placeholder; owner-selected Honda Day/Night/mobile checked, 273 tests pass. Remediation intact, no data changes/publication. Details: docs/honda-photo-diagnosis.md.

## Dashboard stationary photo canvas — visual-only, separate from remediation
- [x] Dashboard-only stationary generated showroom photo and tokenized glass panels; toolbar/sidebar, spotlight data and security gates preserved.
- [x] Owner authenticated before/after Day, Night/mobile and actual scrolling checked; 16 tests passed, build OK. Evidence: docs/dashboard-photo-canvas. No publishing/data changes; consultant browser account unavailable.

## November 9 focused remediation sprint — staging only
- [x] P0: Public stip portal performs zero customer reads; upload returns 503 before body parsing; default-deny SQL staged only.
- [x] P0: Nullable inquiry FK and exclusive lease/task SQL staged; real disposable PostgreSQL A→B and 8-worker claim tests pass; unsafe app submission/dispatch blocked.
- [x] P0: All live ingestion paused; exact default-empty host allowlist and no direct fetch without verified connected-IP egress.
- [x] P1: Accessible inactive stip state, RLS-visible inquiry-based photo read-back and auth-cache regressions; no shared customer/document mutation.
- [x] P2: Review-required noindex privacy/terms drafts and owner/separate-marketing checklist.
- [x] Final 265 tests pass; owner read-back/public 503/mobile verified; build OK; report docs/remediation/sprint-results.md. No publication.
- [ ] BLOCKED: apply/test proposals against a confirmed isolated backend; shared direct stip/Dave RPCs unchanged and not cleared.
- [ ] BLOCKED: real manager/consultant/cross-tenant accounts, vetted DNS/connected-IP egress, provider idempotency/reconciliation, malware/pre-body auth/legal clearance, real authorized inventory and data isolation.

## November 9 launch readiness gate — no publication
- [x] Audited core workflows, tenant policies/provider gates and read-only separate marketing snapshot; NO-GO report: docs/launch-readiness/november-9-gate.md.
- [x] 244 tests passed; authenticated owner primary routes, lead detail, direct routing, day/night/mobile/preferences/sign-out checked. No publication/DNS/legacy or shared-schema changes.
- [x] Staging repairs: auth cache teardown, confirmed call-task insertion, received-byte upload limit, invalid Dave fallback and invitation privacy metadata.
- [ ] BLOCKED real pilot: actual salesperson/manager/cross-tenant accounts, real dealer inventory/destinations/photos, test-data isolation, legal/privacy approval, backup/storage/monitoring evidence and stable URL approval.
- [ ] BLOCKED customer-facing/automation: inquiry vehicle linkage, exclusive follow-up/task idempotency, feed egress policy and inactive stip-token disclosure require isolated testing and reviewed backend changes; exclude uploads/outbound from pilot.

## Owner-critical branded navigation correction
- [x] Replace white Day header/sidebar with full-width rich palette header and automotive image-backed tinted navigation across shared workspace routes.
- [x] Compact colored KPI strip, tinted actionable sections and focal vehicle imagery; retain unified activity and collapsed tools. Follow-up summary no longer nests an accordion or six boxed metrics.
- [x] Compared saved Storm Buddy reference on equal-size canvas; signed-in owner Day/Night/mobile, 14 palette/mode combinations, reload, navigation, contrast >=5.76:1 and no page errors. Report/screenshots: docs/branded-shell-verification.md. No publishing or legacy changes.
- [ ] Blocked: separate salesperson/manager sessions and the actual two owner recording files are unavailable; owner checked both dashboard routes, saved reference comparison is not the recordings.

## Direct Dashboard navigation and deliberate Day theme
- [x] Fix login/default/legacy Dashboard entry, logo and shared lead navigation; retain explicit workspace switch and deep links.
- [x] One Dashboard label, grouped secondary links, deliberate light surfaces and quiet dashboard hierarchy for staff and consultants.
- [x] Captured before saved-appearance and after Day/Night/mobile screenshots; keyboard/preferences checked, 28 targeted tests passed, build OK. Report: docs/dashboard-navigation-verification.md.
- [ ] Blocked: separate salesperson/sales-manager browser checks require active role accounts; only owner memberships exist. Owner checked on both pages, no publishing.

## Editorial dashboard quality correction
- [ ] Inspect signed-in consultant/dealer home, public entry and actual Storm Buddy source; capture before screens.
- [ ] Replace decorative concept hero and oversized KPI cards with linked vehicle editorial spotlight, inline metrics, quiet priority/activity and collapsed tools.
- [ ] Refine this project's public entry only; identify separate DealerIQ marketing project without altering it.
- [ ] Verify linked vehicle switching, mobile, day/night, preferences and regressions; capture after screens and route list. No publishing.

## Floating car dashboard refinement
- [x] Generated decorative concept coupe, isolated depth stage and frosted KPI surfaces; real customer vehicle spotlight untouched.
- [x] Signed-in 1920px desktop, tablet/mobile, day/night, static reduced-motion, non-overlapping metrics and inventory navigation verified; no console errors or horizontal overflow. Eight dashboard/preference tests passed; no publishing.

## Dealership-wide Dave QR & service-to-sales extension
- [x] Generic Talk to Dave sign destinations and manager campaign/service scripts; no VIN or salesperson binding.
- [x] Token-secured public chat with deterministic dealer inventory criteria, fresh availability checks and honest feed status; no full conversational AI reasoning claimed.
- [x] Optional service trade facts, affirmative contact/handoff with full transcript and service QR attribution.
- [x] Owner and anonymous-browser checks: consent rejection, invalid secret rejection, inventory/sold exclusion, duplicate turn replay, handoff dashboard read-back, desktop/mobile. 90 targeted tests passed.
- [ ] Needs Configuration: lower-role/cross-tenant account fixtures and real approved-photo fixtures for complete browser checks.
- [ ] Planned: richer conversational inventory reasoning and feed import of verified options/stock arrival/photos; current search uses saved authorized inventory and does not refresh the provider feed itself.
- [ ] Blocked: stable published domain, real synchronized feeds and verified appraisal/calendar providers before live rollout.

## Signage & General QR Codes
- [x] Inspected DealerIQ marketing source; imported verified banner/A-frame mockups and logo, adapted branding/placements without importing claims or pricing.
- [x] Dealer-scoped drafts, manager-approved destinations, /g/{token}, anonymous scan counts, permanent identity, audited immutable export/reprint snapshots.
- [x] Six template previews, dealer/logo/photo/color/headline/CTA/QR controls, Letter/11x17/18x24/24x36, 300-DPI PDF and QR PNG/SVG; vehicle-print regression tests passed.
- [x] Owner-account browser checks: save/edit/reload/duplicate, PDF/PNG/SVG download, original reprint, card same-dealer guard, unsafe URL/invalid geometry/token mutation blocking, scan-count UI and mobile no overflow. 39 print/QR tests passed.
- [ ] Needs Configuration: dedicated consultant/inventory/cross-tenant account fixtures for full RLS end-to-end checks; owner-only browser verification is not lower-role verification.
- [ ] Needs Configuration: physical printer/phone checks and native-language review; signage controls currently English. External destination lead capture/handoff requires authorized integration.
- [ ] Blocked: production permanent QR printing until stable published domain approval; legacy Dave/service destinations require verified dealer URLs.

## StormBuddy screen frame refinement
- [x] Colored screen boundaries and automotive sidebar picture.
- [x] Upper-right toolbar language, palette and day/night controls; signed-in desktop/mobile checks and settings tests passed.

## DealerIQ 2.0 — replacing legacy at Hiline Motors and VW Richardson (approved 8 Nov 2026)
Legacy stays live until both pass testing. Readiness gates: docs/migration-readiness.md
- [x] Self-service password reset (/reset-password, "Forgot password?" on sign-in)
- [x] Permanent QR resolver /v/{token}: redirects only to verified dealer-matched https destination, safe fallback otherwise, scan log per dealer
- [x] Tests: redirect safety unit tests, SQL resolver test, signed-out scan check
- [ ] Blocked: stable published domain before printing permanent QR on stickers (owner decision)
- [ ] Blocked: dealer inventory exports + legacy QR URL lists for both dealerships
- [ ] Needs Configuration: sender email domain for invitations
- [ ] Next: switch print portal to encode permanent QR once domain is set
- [x] PRIORITY Feed onboarding foundation: Integrations page, provider catalog (vAuto/Cox, CDK, Tekion, custom), HTTPS CSV/JSON/XML pull, signed webhook push (HMAC, 5-min window, replay block, 60/h limit), server-only credentials, owner approval before activation, preview/diff, mapping, run log, retries with backoff, auto-stop after 5 failures + staff alert, AI setup helper, 15-min schedule
- [ ] Needs Configuration: real provider feeds/credentials for Hiline and VW Richardson (vAuto/CDK/Tekion access not verified; user said "Viator", assumed vAuto, confirm)
- [ ] Blocked: SFTP (server runtime can't open SFTP); feed photo import; per-run inventory rollback (pause + imports never delete instead)
- [ ] Needs publish: the 15-minute schedule calls the published app, so scheduled pulls start only after publishing
- [ ] Next: consultant digital business cards; leads/appointments; agentic Dave with scoped tools; Academy/Marketplace (need endpoints)

Statuses: Working / Needs Configuration / Blocked / Planned
Acceptance list for each phase: docs/original-crm-gap-checklist.md (original CRM screens mapped to phases).

## Owner handover — screenshots, manual and super-admin
- [x] Assigned the existing platform-admin role to the confirmed owner account; role/helper checks passed and signed-in /admin lists both dealerships.
- [x] Captured 20 current app screens and prepared a 17-page illustrated manual, standalone screenshot archive and complete guide download; every manual page visually reviewed.
- [x] Handover check: four-vehicle synthetic TEST PDF downloaded, recorded in history; unconfigured production PDF remains disabled. No runtime errors observed.

## Current priority — Inventory & Print Portal
- [x] Editable photo-background, photo-showcase and price-detail sticker templates based on supplied examples; five accent colors, approved vehicle photos, real QR, editable dimensions and Dave call-to-action.
- [x] HP/Epson Letter output and individual-label PDF output selector; per-label pages preserve exact template size and existing authorized snapshot flow.
- [ ] Needs Configuration: Phomemo M220 loaded label dimensions and physical/app-driver print verification; direct Bluetooth printing is not implemented.
- [x] Dealer-scoped configuration, pending CSV URL/ID intake, manager confirmation, server-side unmapped/cross-dealer production blocking
- [x] Immutable draft/published versions, duplicate/revert, bounded millimetre controls, live TEST proof, custom Letter layouts
- [x] Single/bulk TEST PDF, QR PNG/SVG downloads, exact snapshot history and original/refreshed reprint controls
- [x] 17 tests passed; signed-in save/publish/revert/export/reprint; server-side rejection checks; four PDF QR codes decoded; two Letter pages with start label 5
- [ ] Needs Configuration: real existing vehicle URL/export and authorized source interface; no automatic sync adapter yet
- [ ] Needs Configuration: physical phone-scan/printer calibration and exact Avery dimensions
- Remaining limitations: legacy templates use numeric positioning; element designs support drag/resize. Connection test checks mapping only, not reachability/ownership. Production destination export and lower-role account flows need real configuration and dedicated synthetic-role fixtures before being called verified.

## Avery sticker + window addendum studio (extends print portal)
- [x] Avery picker (5160, 5163, 5164, 5126, 5165) based on Avery's published specs, plus custom measurements the dealer enters; the sheet is saved with each template
- [x] Drag-and-drop designer: logo, color, font, title/fields, QR, vehicle photo, line items, totals, disclosure, safe area, bleed; save/publish/version
- [x] Addendum line items (manufacturer / dealer accessory / dealer fee), manual entry + CSV with VIN-then-stock matching; totals never estimated
- [x] Actual-size Letter PDFs, page PNG preview (TEST), vector calibration sheet, X/Y offset + scale correction, bulk pagination with start label
- [x] Print snapshots include the line items, photo and dealer name; production exports still blocked until a verified DealerIQ URL exists
- [ ] Needs Configuration: confirm Avery dimensions against a real package plus a physical printer calibration test; real verified DealerIQ vehicle URLs
- [ ] Planned: vehicle photo URL column in the vehicle CSV (photos are uploads only today)
- [x] Self-service password reset

CRM/Dave rebuild phases below are deferred, not deleted. Existing DealerIQ remains the customer sales experience. No publish, production domain changes, or live migration.

- [x] Phase 1 — Accounts, roles, dealerships, locations, invitations, workspaces, isolation
- [x] Inspected Academy: feed parser reusable (not its delete-missing rule); no Core Key QR found
- [x] Found Core Key QR = KoreKey in HomeGuide AI project (code reference only, no shared data)
- [x] Original CRM gap checklist reconciled with phases
- [x] Phase 2 — Inventory (photo cards, gallery, manual entry, CSV mapping, import runs/history, safe re-imports) — Working; scheduled HTTPS/FTP/SFTP feeds Needs Configuration
- [ ] Original Phase 3 public pages — deferred; print portal uses existing DealerIQ destination URLs instead of new public pages/tokens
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

## DealerIQ 2.0 — Conversations, Deal Desk, Lenders
- [x] Customers/leads + conversation inbox (history, assignment, takeover, internal notes, status audit); no external SMS/email
- [ ] Needs Configuration: SMS/email provider + consent/opt-out; Dave auto-replies
- [x] Deal desk: multi-pencil, configurable fees/tax + disclaimer, payment math tests, trade allowance/payoff/equity, manager approval, deal status
- [x] Lender partner profiles with integration status; credit submission disabled, no SSN collection
- [x] Deal desk refinement: 3-column pencil screen, status tracker, finance/cash/lease (lease only with verified residual/MF/source), warranty/GAP/accessories, fee rules + disclosure, APR×term matrix, Print pencil, F&I handoff, Dave scenario tool
- [ ] Planned: F&I product menu/pricing presentation, e-sign/contract, appointments
- [ ] Blocked: credit applications/lender submission (compliant provider, consent, security review)

## Salesperson dashboard + AI copilot
- [x] Consultant landing dashboard: assigned leads, handoff queue (SLA, claim/ack), unread, follow-ups, appointments, deals, inventory picks, card, performance, Academy
- [x] DB: tasks, appointments, handoff fields, read state, manager-only reassign
- [x] AI copilot with confirm-before-act + audit; AI Workforce reuse audit/adapter
- [x] "My AI Assistant" panel in salesperson + dealership workspaces: Sales Copilot / BDC / Desk Manager (staff-only), lead/conversation/vehicle/appointment/deal context, saved chats, confirm-before-act (task, appointment, internal note), audited
- [x] UX pass: vehicle thumbnails (cards/list/detail) with fallback + labeled synthetic sample photos; sample sticker/addendum gallery; lead/deal/conversation handoff (request/accept/ack with context); lead dedupe; profile photo + digital business card with consent lead capture and attribution
- [ ] Needs Configuration: external AI Workforce service (URL/API/auth) — only AI Agent Collective found (roofing chat, no API); copilot uses built-in provider via adapter
- [ ] Planned: digital card/QR, Academy training, team calendar, SLA alerts/notifications outside the app, Dave customer chat creating handoffs automatically

## Dave Agent Studio + Road to the Sale (9 Nov 2026)
- [x] Agent Studio: persona, greeting, tone, length, language/bilingual, required AI disclosure, versions, publish/rollback, audit, manager-only
- [x] Road-to-sale engine + workflow editor (toggle/reorder optional steps, EN/ES wording), test chat with real inventory, stage funnel, sample transcripts
- [x] Test-chat handoff creates [TEST] lead + transcript + summary note + handoff request; consent-gated follow-up enrollment
- [ ] Blocked (owner approval): route customer QR scans / website embed to this Dave instead of legacy DealerIQ pages
- [ ] Needs Configuration: voice (ELEVENLABS_API_KEY); real appointment booking calendar (Dave only requests times)

## AI Marketing Studio (approved 9 Nov 2026)
- [x] My Day collapsible card + full Marketing workspace (/c and /d), Dealer Marketing agent adapted from AI Agent Collective code (no live link)
- [x] Drafts, approval queue, calendar, published, analytics; draft→submitted→approved/rejected→scheduled→published/failed with versions + audit
- [x] Manager rules: brand guidelines, banned phrases, allowed channels, rep self-approval of personal posts, allowed accounts, approved promotions
- [x] Compliance checks (prices, financing, banned phrases, non-dealer phone, real video needed); database-tested security and roles
- [ ] Blocked: automatic publishing — needs approved Meta/TikTok/Google OAuth apps and a website/CMS connection; manual copy/export + "mark published with link" meanwhile
- [ ] Planned: engagement analytics (needs connected accounts); video upload library for TikTok/YouTube

## HarborShield ThreeSixty gifting (approved 9 Nov 2026)
- [x] Owner program settings, retention counts, gift button (sold leads, spotlight, sold-deal delivery checklist), secure single-use customer page with consent/sharing/revocation, Marketplace links
- [x] Database-tested: program/stage/role rules, dedupe, consent for email/SMS, expiry, single use, cross-dealer isolation, audit
- [ ] Blocked (HarborShield side): register DealerIQ as a signed partner (partner row + secret bound to each dealership); then set HS36_PARTNER_BASE_URL/SECRET/TENANT here
- [ ] Blocked: HarborShield has no partner endpoint for vehicle profiles, documents/photos or dealer-gifted complimentary months
- [ ] Needs Configuration: email/SMS provider for invitations; commercial approval of complimentary months; Marketplace member free-listing rule (not found in Marketplace code)

## Digital Deal & Contracting Center (approved 9 Nov 2026)
- [x] Deal Paperwork section on deal page: credit/contract/vault statuses, manager-only contract prep/approve/send, TEST rehearsal, audit
- [ ] Blocked: hosted credit application provider (RouteOne/Dealertrack/partner) agreement + credentials
- [ ] Blocked: e-sign provider connection (Scrive available, not connected) + dealer-approved contract templates and legal review per state
- [ ] Blocked: HarborShield document deposit partner endpoint + DealerIQ partner registration
- [ ] Needs decision: separate F&I manager role (today owner/sales manager act as F&I)

## Live Alert Center (approved 9 Nov 2026)
- [x] Event alerts (QR scan throttled, Dave chat, lead, customer message, handoff, appointment, deal approval, manager task), overdue/escalation sweep, inbox + bell + unread count, filters, deep links, claim, rep mutes/quiet hours, manager routing page
- [ ] Blocked: phone/browser push — needs a push service (Firebase Cloud Messaging connector or VAPID keys); then device registration + service worker
- [ ] Blocked: native iOS/Android app — no app wrapper, APNs or FCM credentials
- [ ] Needs Configuration: always-on scheduler for overdue/escalation checks when nobody has the app open

## Multilingual Dave (approved 9 Nov 2026)
- [x] 11 languages, detection + manual picker, per-conversation language, RTL, AI-translated replies with exact-number checks, English handoff translation, Studio language/greeting settings, tests
- [ ] Blocked: voice in any language — no speech provider connected (ElevenLabs key absent); Urdu, Punjabi, Cantonese not on that provider's list
- [ ] Needs review: native-speaker review of AI translations and custom greetings before customers use this Dave (customer QR still routes to legacy)

- [ ] Custom color picker: owner chooses own palette combination beyond presets (queued after capability audit)

- [x] Assistant conversational like Stormy: clicking portrait opens chat and she replies to any message (real tools, no fake data)
- [x] Dealer-saved assistant name (owner sets in settings)
- [x] Consultant dashboard: tapping a customer in activity box previews their vehicle in the spotlight before claiming
- [x] Consolidate dashboard KPI tiles into one compact scoreboard
- [ ] Colors: custom color picker + NFL team-inspired palettes
