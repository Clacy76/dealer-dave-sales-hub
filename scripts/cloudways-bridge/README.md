# DealerIQ Cloudways photo bridge (HiLine · DealerSync)

Runs **on HiLine's Cloudways server**, next to the existing DealerSync delivery. It reads
`dealersync-dealeriq.csv` read-only, downloads only owner-approved `images.dealersync.com`
photos, re-encodes them (metadata removed) and sends them to DealerIQ over HTTPS.

* No SFTP connection, no Cloudways password, no shared secret. The bridge creates its own
  Ed25519 key; DealerIQ stores only the **public** key, registered by the HiLine owner.
* Every request is signed, timestamped (±5 min) and single-use (replays are refused).
* `dealeriq2_feed`, the CSV and legacy delivery are never written, moved or reset.
* Covers/galleries use owner-approved phases. Recurring inventory/photos require a separate saved owner policy; recurring display approval is opt-in.
* `dealersync-push.php` is deprecated and refuses to run.

## Files to upload (only these three)
`dealeriq-photo-bridge.php`, `config.example.php`, `test.php`
→ `/home/master/applications/cudggbtdfk/private_html/dealeriq-bridge/` (outside `public_html`).

## One-time setup (Cloudways → Server → Master Credentials → Launch SSH Terminal)
```sh
cd /home/master/applications/cudggbtdfk/private_html && mkdir -p dealeriq-bridge && chmod 700 dealeriq-bridge && cd dealeriq-bridge
# upload the three files here (SFTP as the master user, or paste with nano)
ls -l /home/master/applications/cudggbtdfk/public_html/data/dealersync-dealeriq.csv   # confirm real path
cp config.example.php config.php && chmod 600 config.php                              # edit sourcePath if different
php -m | grep -Ei '^(sodium|curl|gd)$'                                                # all three must print
php -d zend.assertions=1 -d assert.exception=1 test.php                              # must end with PASS
php dealeriq-photo-bridge.php keygen     # prints a 44-character PUBLIC key
```
Paste that public key into **DealerIQ → HiLine → Integrations → Cloudways photo bridge → Register key**,
then click **Record November 13 DealerSync permission**.

## Three-car test
```sh
php dealeriq-photo-bridge.php ping      # "Key accepted for HiLineMotors"
php dealeriq-photo-bridge.php source    # CSV held privately; prints rows / VIN+stock matches / photo links
```
In DealerIQ type `APPROVE 3 COVER TEST` and click **Approve 3-car test**, then:
```sh
php dealeriq-photo-bridge.php photos    # stores 3 cover photos privately
```
Refresh the panel: the three stored covers appear with VIN and stock. Click
**Approve these 3 for vehicle galleries** only if they are correct.

## All cars (after the three-car test is approved)
1. Upload the new `dealeriq-photo-bridge.php` over the old one. In `config.php`, set `'photoLimitPerRun' => 300,` and add `'runSeconds' => 240,`.
2. Run `php -d register_argc_argv=1 dealeriq-photo-bridge.php source` once. This refreshes the unmatched and missing car lists in DealerIQ.
3. In DealerIQ, confirm the test, type the approval phrase and queue covers. Then run `photos` by hand once and check the panel.
4. Do not install the former fixed-UTC source/photos schedules. See the daily runner below; remove only earlier DealerIQ bridge cron lines, never DealerSync delivery jobs.
5. When covers finish, approve them for display, then queue full galleries and approve each finished batch. Failed photos retry up to three times, waiting longer each time (1, 4 and 16 minutes). After that, the panel lists them by car and offers Retry.

The bridge never edits or moves the DealerSync CSV, and it never deletes or hides cars. `source` still only stores/compares the feed; `daily` is the separate policy-authorized inventory operation.

## If approved batches are queued but `tick` is silent

Upload the current `dealeriq-photo-bridge.php`; older versions only processed photos after a cron-started `daily`, not after a manual `daily` or a newly approved gallery batch. Keep `config.php`, `private/bridge.key`, `state/` and the existing cron unchanged. To process one bounded batch immediately with the already-installed compatible bridge, run:
```sh
cd /home/master/applications/cudggbtdfk/private_html/dealeriq-bridge
php -d register_argc_argv=1 dealeriq-photo-bridge.php photos
```
The current script also discovers approved batches every five minutes while idle and arms photo work after a manual `daily`.

## Daily inventory + delta photos at 02:35 America/Chicago

These files are prepared in the project, not installed remotely. Publish the new DealerIQ code before using `daily`/`tick`; the older production receiver does not support them.

1. Upload the updated `dealeriq-photo-bridge.php` and `test.php` into the **existing private folder**. Preserve `config.php`, `private/bridge.key` and state; no key rotation or SFTP password is required.
2. Edit existing `config.php`: `baseUrl` must be `https://newlook.dealeriq.co`; preserve the verified CSV path and set `photoLimitPerRun` to 300 and `runSeconds` to 240. Do not overwrite config with the template.
3. On Cloudways:
```sh
cd /home/master/applications/cudggbtdfk/private_html/dealeriq-bridge
php -l dealeriq-photo-bridge.php
php -d zend.assertions=1 -d assert.exception=1 test.php
php -d register_argc_argv=1 dealeriq-photo-bridge.php ping
date '+%Z %z'
stat -c '%y %s %n' /home/master/applications/cudggbtdfk/public_html/data/dealersync-dealeriq.csv
```
`test.php` checks winter/summer Central time, once-per-day and spring-forward; it does not contact DealerSync.
4. DealerIQ → HiLine → Integrations → **Daily HiLine sync**: select recurring sync, prices/mileage, desired new-vehicle and photo choices, and save with `ENABLE DAILY HILINE SYNC`. Missing-car flagging only adds review metadata; it never changes availability. Saved sold/hidden/pending cars remain unchanged. To remove daily display review, independently select automatic display and use `ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS` instead. Without this second choice, photo display still requires review.
5. After publication and a saved policy, run once:
```sh
php -d register_argc_argv=1 dealeriq-photo-bridge.php daily
```
Verify DealerIQ last-success/error and inventory/photo counts. This command actually imports according to the selected policy; do not run merely to test an unapproved policy.
6. Cloudways → Application → Cron Job Management → Advanced: install **one** line (use the verified absolute PHP path from `command -v php` if cron cannot locate `php`):
```cron
* * * * * cd /home/master/applications/cudggbtdfk/private_html/dealeriq-bridge && php -d register_argc_argv=1 dealeriq-photo-bridge.php tick >> state/bridge.log 2>&1
```
Cron wakes 1,440 times/day locally. Idle local ticks make no HTTP requests; a lightweight signed queue discovery runs every five minutes so owner-approved manual gallery batches are discovered too. The PHP runner checks America/Chicago, independent of the Cloudways cron timezone. At 02:35 it starts a daily run, then drains bounded photo batches while work remains (up to 20 hours/day); existing retry deadlines/leases apply. Running `daily` manually arms the same photo worker. Complete galleries may take multiple days. Spring-forward has no 02:35; that day starts at 03:00. Fall-back still runs once per local day. A stale/missing delivery retries every 15 minutes until 06:00, never imports yesterday's file. Errors are in the owner panel/activity log and private bridge log; no email/SMS alert provider is configured by this change.

**Delivery prerequisite:** historical provider timing was approximately 03:33 Central, later than the requested 02:35. Current Cloudways delivery time has not been verified remotely. For a guaranteed fresh 02:35 pickup, delivery must finish and be stable by 02:30; otherwise this runner waits for it. Do not change legacy delivery yourself without the provider/owner's confirmation.

Rollback: disable the daily policy, remove only this bridge cron line, keep all private keys/CSV/vehicle/photo records. No destructive migration rollback is required. The earlier database backup was available but a restore has not been tested.
