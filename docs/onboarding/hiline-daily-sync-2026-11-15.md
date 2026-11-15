# HiLine daily automation — November 15, 2026

## Actual state
- Owner **ASSIGNED**; authenticated owner panel and disabled policy save/readback verified.
- Shared database migrations **0068 and 0069 applied**, functions/table confirmed by live reads. Additive only; no source activation, vehicle import or photo download was started by this work.
- Current readback: **150/223 cover items stored**, 73 queued; completed three-car canary remains approved. **No galleries queued.** Counts can change while the owner's already-running bridge works.
- New daily PHP/receiver/controls are **preview code, not published** in this turn. Existing production remains https://newlook.dealeriq.co.
- Daily policy **disabled**, automatic display **false**, no last daily success. No Cloudways cron installed or remotely inspected.

## Implemented
- Existing `source` stays photo-only: private receipt, exact headers/DealerId and VIN+stock comparison; it never imports inventory.
- Separate signed `daily` operation: timestamp/nonce/Ed25519 verification before privileged work; current Central-day delivery required; exact saved mapping and complete unique identities; locked owner policy and transactional existing import RPC.
- Existing matched vehicles update only selected price/mileage; manual overrides remain authoritative. New vehicle insertion requires explicit policy selection and uses mapped feed facts. Stock/VIN changes are not silently reconciled: mismatches abort for owner review. Saved sold/hidden/pending states are preserved. Missing records remain retained; optional missing_since review flag only, no delete/hide/sold action.
- One-time recurring photo policy chooses off/covers/galleries; queues only source hashes never already queued/stored. Per-vehicle jobs use existing byte validation, private storage, uniqueness, leases, attempts and backoff. No automatic requeue of exhausted failures. Unchanged URL hashes are not redownloaded; same-URL image replacement is not detected.
- Separate explicit automatic-display opt-in; default is pending review. Paused/revoked daily policies deny daily item writes; no manual jobs were converted to daily jobs.
- Central-time local tick at 02:35 independent of server cron timezone; DST tested, spring gap uses 03:00. Idle ticks make no HTTP calls. Fresh delivery waits/retries every 15 minutes until 06:00; bounded photo runs drain only during a capped work window, stopping at idle. Full galleries may take multiple days, not guaranteed complete at 02:35.
- Owner Integrations status, last inventory success and safe error; activity/audit failures plus private Cloudways log. Email/SMS alerts are **not connected**. Dashboard home last-run widget is **not added**; status is in Integrations.

## Required before live automation
1. Review and publish the new functionality; this turn did not silently publish.
2. Update only `dealeriq-photo-bridge.php` and `test.php` in `/home/master/applications/cudggbtdfk/private_html/dealeriq-bridge/`. Preserve config/key/state; ensure existing config baseUrl is `https://newlook.dealeriq.co`.
3. Owner selects and saves the recurring policy once in HiLine Integrations. Full galleries and ongoing display approval are distinct choices; this request did not supply automatic display approval.
4. Run the documented `daily` command with that approved policy and verify real inventory/private-photo/gallery results. The full enabled inventory-to-gallery flow has **not been exercised** here; do not claim it validated.
5. Install the single documented Cloudways cron only after that validation. No SSH/server access is available here to install it.

Exact commands, prerequisites, fallback timing and rollback: `scripts/cloudways-bridge/README.md`, section **Daily inventory + delta photos at 02:35 America/Chicago**.

**Timing conflict:** historical provider notification says approximately 03:33 Central, later than 02:35. Current arrival timestamp is not independently verified. Fresh 02:35 import requires delivery complete/stable by 02:30; otherwise the runner waits. Legacy CSV delivery remains unchanged.

## Verification and limitations
- 34 targeted TypeScript tests passed (authorization/consent, freshness/DST, photo signature/proof/intake).
- PHP syntax and offline signing/permissions/sanitizer tests passed; five Central scheduling assertions include summer/winter, once/day and spring gap.
- Both applied migration files compiled in disposable PostgreSQL inside a rolled-back transaction. Kept `scripts/sql/hiline-daily-policy.test.sql` verified non-owner denial, safe policy values, separate auto-display consent, pause denial and paused photo queue.
- Authenticated preview owner saved **disabled** policy and read it back; unsigned daily request **401**. Policy screenshot inspected. No enabled real import executed; atomic full inventory mutation, alert delivery and remote cron remain unverified.
- Latest harness build **OK**, no unresolved errors. Existing page metadata present; showroom styling/layout unchanged.
- Prior Nov15 13:51:44 UTC database backup availability evidence preserved; restore not tested. Rollback is disable policy/remove only bridge cron, preserving data and additive schema.

Modified: daily-sync modules/tests, DailySyncPolicy/PhotoBridgeCanaryPanel, photo-bridge modules, two migrations, Cloudways PHP/config/tests/README, inventory architecture note, roadmap and this report.