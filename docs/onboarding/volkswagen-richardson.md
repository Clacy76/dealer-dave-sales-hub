# Volkswagen of Richardson — controlled onboarding runbook

**STAGING PREPARATION ONLY • HOLD / NOT AUTHORIZED • November 9, 2026**

Target: Tuesday November 10 or **preferred Wednesday November 11, 2026**. Neither is a committed launch date. This plan does not authorize publication, DNS, dealer access, live customer capture, messaging, finance, or legacy/Academy changes. No dealership/contact record has been created. No feed has been requested or fetched.

## Readiness and ownership

| Item | Status / accountable person |
|---|---|
| Platform approval owner | Curtis Lacy; separate written approval required for each access/release action |
| Dealer legal entity / existing tenant ID | **UNCONFIRMED**; verify official entity and locate existing tenant before considering creation; never reuse QA/Lacy or invent a Volkswagen tenant |
| Dealer authorized signer | **UNCONFIRMED** — name, title and signing authority required |
| Dealer inventory/DMS contact + backup | **UNCONFIRMED** — named business contacts and verified callback channel required |
| Feed provider technical contact | **UNCONFIRMED** — provider name, named contact, approved interface and contractual permission required |
| Import operator / rollback owner | **UNASSIGNED** — named authorized staff before window starts |
| Sales manager + pilot salesperson | **UNCONFIRMED** — approved accounts and dealership/location roles required |
| Legal/privacy reviewer + monitoring owner | **UNASSIGNED** |
| Three-hour window | **UNCONFIRMED** — start/end, time zone, dealer/provider attendance, emergency stop contact; use America/Chicago and record corresponding UTC times |

### Dealership authorization blockers — all unchecked

- [ ] Signed permission identifies legal dealer/location, provider, exact source/interface, approved account and authorized operators.
- [ ] Read-only inventory scope explicitly covers VIN, stock, vehicle attributes, options, price, approved photos/rights and availability; no DMS write-back, customer, credit, document or finance access.
- [ ] Dealer/provider authorize export/transport, copying and storage of photos, retention, support access, revocation, and deletion/recovery responsibilities.
- [ ] Exact source identifier/URL, protocol/format, field dictionary, full snapshot vs delta, frequency, pagination, timezone, rate limits and provider total-count semantics confirmed through verified contacts.
- [ ] Written approximately **180-minute** access window and named available contacts confirmed; no early connectivity test, login, DNS probe or fetch.
- [ ] Secure credential delivery confirmed; **never request passwords/tokens in chat**, email, tickets, screenshots, repository, CSV reports or this runbook.
- [ ] Curtis approves this particular controlled rehearsal and read-only scope. Dealer permission does not itself authorize public launch.

### Technical blockers — authorization/credentials do not clear these

- [ ] Confirm isolated staging backend/storage and dealer tenant; shared connected backend is **not** a safe destination for this rehearsal. No schema application or real dealer/customer writes there.
- [ ] Review/apply remediation proposals only to approved isolated staging; anonymous revoked/expired/completed stip RPCs must return no customer data. UI closure alone is insufficient. Public stips/uploads remain off.
- [ ] Deploy/test conversation-specific vehicle linkage; same test contact A→B must retain A history and read back B through Dave/lead/handoff/dashboard. Current compatible read fix is not complete migration certification.
- [ ] Implement vetted all-address DNS and connected-IP enforcing egress, exact approved hosts, private/metadata/rebinding/redirect rejection, byte/time caps and provider adapter tests **before feed fetch**. Current direct fetch is blocked even with credentials.
- [ ] Owner feed approval and technical release review both pass. Existing hard release gates stay closed; this document cannot enable them.
- [ ] Owner/manager/salesperson/other-tenant account tests, private photo approval/path checks, auth-cache teardown, no QA/sample leakage, backup and restore evidence pass.
- [ ] Legal signs off operator/contact, consent/AI disclosure, privacy/terms, retention and access controls. Existing pages remain REVIEW REQUIRED drafts.
- [ ] Monitoring owner tests redacted logs, inventory reconciliation, photo failures, tenant denials and feed-off procedure. No untested alert-delivery claim.
- [ ] Stable public QR destination and separate publication approval before customer-facing printing. Staging proofs never authorize production labels.

**Alternative:** if network egress is still blocked, the dealer may supply an explicitly authorized export through an approved secure channel during the window. Rehearse parsing/import only into approved isolated staging; this is **not a working live feed**. Without isolation, perform local validation of an approved export only if its storage/handling is authorized; otherwise use existing browser-only DEMO fixtures, never real data. If any prerequisite fails, do not start access; reschedule rather than squeeze security work into three hours.

## Secure intake and source contract

1. Verify dealer/provider identity out-of-band with the signed document's contact; no guessed names/source or unsolicited credential use.
2. Confirm isolated destination first. Authorized operator adds required private values in **Project Settings → Secrets** only in the approved environment, or uses a separately approved provider secret vault. No invented upload/intake service is claimed. If environment-specific separation is unavailable, intake is blocked.
3. Prefer scoped, read-only, short-lived provider credentials restricted to the authorized interface/window. Record secret reference, recipient, expiry and revocation responsibility, never the value. Existing feed credentials belong in restricted service-only storage; do not add a new ad-hoc storage path.
4. Reject credentials sent in chat; do not repeat or use them, request dealer rotation and approved secure delivery. Mask headers/query tokens in logs. Dealer revokes window credentials at end and confirms closure.

## Mapping contract — dealer must fill actual source columns

| Source column (TBD) | Target / validation | Required acceptance |
|---|---|---|
| VIN | VIN identity; normalize case/whitespace | Real 17-character VIN, permitted characters/checks; duplicates/conflicts quarantined; exact dealer identity |
| Stock | Stock identity | Preserve leading zeros; unique within dealer; VIN-first then stock match; never silently merge different VINs |
| Year | Year | Integer; documented source validation, no invented year |
| Make / model / trim | Separate vehicle fields | Preserve provider values; optional trim stays unknown if absent |
| Options / features | Structured/list source contract | Confirm supported mapping before acceptance; do not infer equipment from model/trim |
| Price / currency / price type | Authorized price field | Document USD, MSRP vs advertised price, decimal/blank/zero semantics; missing price stays unknown, no estimates |
| Photos / sequence / primary | Exact VIN/stock-linked approved photo workflow | Confirm import support separately; CSV row import does not prove photo ingestion. Licensed dealer images only, scoped private paths, approval required; no image = **Photo unavailable** |
| Availability / sold / timestamp | Explicit source status + snapshot metadata | Define status translation; only explicit authorized status changes. Missing row never deletes or marks sold; missing_since only after clean complete snapshot |
| Detail URL / QR destination | Verified dealer-matched HTTPS mapping | No invented VIN URL; stable vehicle id/public_token preserved; unmapped/conflicting destination blocks production export |

Save mapping version, source export timestamp, safe checksum, snapshot/delta declaration and provider expected row total with the batch. VIN/stock errors, pagination failure or partial export invalidate completeness. Unknown columns/features/photos are reported, not silently treated as mapped.

### Current implementation limits (checked against local import code)

Supported CSV targets include `vin`, `stock_number`, `year`, `make`, `model`, `trim_level`, `price`, `msrp`, `mileage`, `condition`, `status`, `body_style`, `exterior_color`, `interior_color`, `engine`, `transmission`, `drivetrain`, `fuel_type`, `description`, `source_key`, `source_updated_at`, `external_vehicle_id`, `external_dealer_id`, `original_vehicle_url` (`src/lib/inventory/csv.ts`). Source header aliases are auto-detected but must be reviewed. Parser requires VIN **or** stock; the pilot's stricter requirement is a verified real VIN **and** stock for all ten QR vehicles. Parser checks VIN length/excluded letters, not a claimed comprehensive VIN check-digit certification. Price/status/condition validation does not replace dealer semantic confirmation.

**Options and photo URLs have no implemented CSV/feed import targets.** Feed JSON flattening/XML parsing does not add those capabilities. Options require approved isolated manual entry or a separately implemented/tested mapping; exact licensed photos require the existing inventory photo-management workflow. They are explicit technical gaps for a full automatic sync, not dealer credential blockers. Until resolved, Dave must say unknown and imagery must show Photo unavailable. Default rehearsal to approved **upsert**; full-snapshot missing flags need explicit clean-completeness review. Current live adapter is blocked by `src/lib/release-gates.ts` and `src/lib/feeds/security.ts`.

## Three-hour execution

See [minute-by-minute schedule](volkswagen-richardson-window.md): exactly minutes 000–179, covering authorization check, single approved acquisition, dry-run, manager sign-off, atomic import, reconciliation, 10-vehicle QR/Dave tests, role/consent/handoff checks and shutdown. **GO decisions are prerequisite approvals, not permission to override locks.** Paused time consumes the window; stop at the authorized end, never extend without new written authorization. Failed gate skips dependent steps and enters shutdown.

## Reconciliation and ten-real-vehicle acceptance

Use [reconciliation template](volkswagen-richardson-reconciliation.md); no numbers/results are prefilled.

- Match provider declared total → received rows → parser valid/invalid/duplicates → committed inserted/updated/unchanged/conflicted counts. Document exact RPC counter semantics; never add overlapping categories to fabricate equality. Every discrepancy needs an explanation and manager sign-off.
- Missing-price/photos and unavailable/unknown-status counts are visible. Required identity conflicts, unexplained count discrepancies, cross-tenant data or wrong images are STOP conditions. Missing photos may be accepted explicitly with **Photo unavailable**, never replacement stock imagery.
- Select **10 distinct real VINs/stocks from this authorized dealer export**, including image-present and missing-image cases when available; if fewer than ten, acceptance is incomplete, never substitute demo vehicles.
- For each: compare VIN/stock/details/price/status against export; scoped photo loads desktop/mobile Day/Night, expiry refresh/error fallback never changes vehicle; staging QR proof scans to exact vehicle/destination or declared safe fallback. No stable approved public domain = production printing blocked.
- Dave asks VIN-specific price, trim, options and availability; answers grounded in saved authorized facts, explicitly unknown when absent, no invented equipment/payments. Switch A→B with same **consenting staff test contact**, preserve prior A and verify B read-back in lead, handoff and spotlight.
- Scan/view alone creates no lead. Test consent refusal and explicit grant, request→authorized salesperson claim→acknowledge, manager-only reassignment and optional staff test appointment in isolated staging. No real customer records, real SMS/email, auto-outbound or finance submissions. If public QR submit remains locked, these are **BLOCKED**, not passed via demo simulation.

## Retry / rollback / feed-off

- Before commit: save isolated pre-import snapshot/backup, batch identity and approved mapping. Dry-run errors = no writes. Commit through existing atomic/idempotent `commit_inventory_import`; never direct row writes.
- Failed/uncertain commit: read batch status first. Retry same batch/idempotency identity only after confirming supported semantics; do not create a new batch just to bypass uncertainty. Retry transient approved acquisition at most once within the window/provider limit; authorization/identity/security failures never retry.
- After incorrect commit: **STOP all further imports and disable schedule/source/provider access**; retain audit evidence. There is no asserted one-click undo. Recovery owner reviews affected-row diff/manual overrides and restores approved isolated backup or corrective snapshot under explicit approval; preserve permanent ids/tokens and history. Never delete real customers or blindly replay into shared data.
- Feed-off remains default. Verify source disabled/paused plus schedules/webhooks denied by release gate, no in-flight retry and no outbound tasks. Record last accepted batch and revocation confirmation. Existing gate tests prove code containment, not a deployed live-provider emergency switch.
- Public stips/uploads, follow-up outbound and finance remain off throughout. Dispatcher lease/provider idempotency blockers remain on the remediation list even when excluded from this rehearsal.

## Deliverable / decision

Record authorized attendance/window, redacted acquisition receipt, mapping version, batch report, ten-vehicle matrix, role/consent/handoff evidence, privacy approval, monitoring and feed-off proof. No secrets or customer documents in evidence. Manager and Curtis sign **PASS / FAIL / BLOCKED** for each gate; unperformed tests are BLOCKED.

**Current decision: BLOCKED controlled real-data rehearsal and NO-GO public launch.** Preparation is ready; dealership authorization/contact/source/window and isolated technical remediation remain unconfirmed. Nothing published, fetched, enabled or created. References: [remediation results](../remediation/sprint-results.md), [owner gate checklist](../remediation/owner-review-checklist.md). This runbook supersedes older readiness claims for the revised first-dealer target; Hiline/legacy operations remain untouched.