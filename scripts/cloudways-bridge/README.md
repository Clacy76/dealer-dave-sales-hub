# DealerIQ Cloudways photo bridge (HiLine · DealerSync)

Runs **on HiLine's Cloudways server**, next to the existing DealerSync delivery. It reads
`dealersync-dealeriq.csv` read-only, downloads only owner-approved `images.dealersync.com`
photos, re-encodes them (metadata removed) and sends them to DealerIQ over HTTPS.

* No SFTP connection, no Cloudways password, no shared secret. The bridge creates its own
  Ed25519 key; DealerIQ stores only the **public** key, registered by the HiLine owner.
* Every request is signed, timestamped (±5 min) and single-use (replays are refused).
* `dealeriq2_feed`, the CSV and legacy delivery are never written, moved or reset.
* Only the owner-approved three-car test is served. All-cars import and daily scheduling stay locked in code.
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
4. Turn on the schedule (Cloudways → Application → Cron Job Management → Advanced). Both lines use the flock lock and only process photos the owner has approved:
```
15 7 * * * cd /home/master/applications/cudggbtdfk/private_html/dealeriq-bridge && php -d register_argc_argv=1 dealeriq-photo-bridge.php source >> state/bridge.log 2>&1
*/5 * * * * cd /home/master/applications/cudggbtdfk/private_html/dealeriq-bridge && php -d register_argc_argv=1 dealeriq-photo-bridge.php photos >> state/bridge.log 2>&1
```
5. When covers finish, approve them for display, then queue full galleries and approve each finished batch. Failed photos retry up to three times, waiting longer each time (1, 4 and 16 minutes). After that, the panel lists them by car and offers Retry.

The bridge never edits or moves the DealerSync CSV, and it never deletes or hides cars. A new daily CSV only adds photos the owner queues.

## Not yet enabled
Full 237-car covers, galleries and the daily cron are deliberately locked until the three test photos are reviewed.
