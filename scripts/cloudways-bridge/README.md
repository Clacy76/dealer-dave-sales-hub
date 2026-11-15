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

## Not yet enabled
Full 237-car covers, galleries and the daily cron are deliberately locked until the three test photos are reviewed.
