# HiLine gallery queue repair — November 15, 2026

## Live evidence before repair
- 226 committed photos and 3,152 queued items across 17 jobs; zero leased, stored-awaiting-commit, failed or retrying items.
- Six owner-approved manual gallery batches contained 3,141 items; 11 additional daily cover items were queued separately.
- The registered production bridge key's last signed request was the successful manual `daily` at 21:29:18 UTC. No subsequent `claim`, `bytes`, `fail`, `ping` or `tick`-originated request reached production.
- Daily inventory committed at 21:29:23 UTC: import `e89fc88c-7288-432b-90c2-873ed7485040`, 237 rows, 11 created, 2 updated, 224 unchanged, zero errors/conflicts. Live policy `last_success_at` was set and `last_error` was null.
- Vehicles remained 244 available and 1 hidden. No queue, inventory, vehicle status, approval or key writes were made during diagnosis.

## Root causes
1. `diq_cmd_daily()` returned its result but only `diq_cmd_tick()` wrote `workUntil`. A manually run `daily` therefore did not arm photo processing. Outside the daily window, later ticks returned silently without a `claim` request. Owner-approved manual gallery batches had the same discovery gap.
2. The Integrations **Refresh status** button refreshed only photo-job state. `DailySyncPolicy` loaded its status only on mount, so the prior 21:19 failure remained visible after the 21:29 success until a full page reload.

## Minimal repair
- `scripts/cloudways-bridge/dealeriq-photo-bridge.php`: persist daily state for both manual and cron runs; arm photo work for `synced` and `already_synced`; discover approved work every five minutes while idle; continue active work each minute; clear stale idle markers before each run. Existing leases, retry limits, VIN+stock lookup, source hashes, signature verification, owner approvals and queue contents are unchanged.
- `scripts/cloudways-bridge/test.php`: assertions for manual/idempotent daily arming, disabled/waiting states, active work and idle discovery/no-request ticks.
- `src/components/feeds/PhotoBridgeCanaryPanel.tsx` and `DailySyncPolicy.tsx`: Refresh now reloads both photo and daily status.
- Documentation and roadmap updated. No SQL migration or backend endpoint change was needed.

## Verification
- PHP syntax passed; offline PHP assertions passed, including Ed25519, VIN+stock+hash matching, sanitizer and scheduling states.
- 13 existing inventory/photo TypeScript tests passed.
- Preview build OK.
- Signed-in browser verification on HiLine Integrations showed `Policy enabled · Last inventory success 11/15/2026, 9:29:23 PM`, no daily error alert and no page errors. Clicking Refresh issued separate live `getPhotoCanaryStatus` and `getDailySyncPolicy` requests.
- Published verification at https://newlook.dealeriq.co passed: home HTTP 200; signed-in Refresh issued both live status requests, showed the 21:29:23 success, no daily error alert and no page errors.

## Remaining external step and honest progress
The patched PHP file must replace the copy in `/home/master/applications/cudggbtdfk/private_html/dealeriq-bridge/`. Preserve `config.php`, the existing private key, state and cron. No key rotation or SFTP password is needed. The existing installed bridge can process one bounded batch immediately with `php -d register_argc_argv=1 dealeriq-photo-bridge.php photos`.

No new real photo was transferred by this repair. At the final pre-upload readback, 226 remained committed and 3,152 queued; the key's last request remained 21:29:18 UTC. Actual gallery progress must be verified from new signed claims, committed counts and per-item errors after the owner runs/uploads the bridge.
