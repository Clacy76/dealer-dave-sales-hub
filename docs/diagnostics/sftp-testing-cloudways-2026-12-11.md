# Saved SFTP connection testing

## Required behavior

Testing must use this dealership's saved connection and password, fetch only an approved matching file, and return a read-only preview. A missing testing service must not be reported as a bad password or a successful connection. No test imports inventory or activates a feed.

## Confirmed blocker

The app's secret-name listing on December 11 has neither `SFTP_PREVIEW_URL` nor `SFTP_PREVIEW_SECRET`. No SFTP hosting connection is available through the connected services. Existing source settings alone do not install the Node testing service. Jawad chose the existing Cloudways server; no Cloudways installation or server access was performed here.

## Cloudways administrator handoff

Use the existing `scripts/sftp-relay/preview-service.mjs` and `preview.mjs`, **not** `relay.mjs`. The latter is an independent scheduled-import path and must not be installed or scheduled for this request.

1. Confirm the Cloudways account permits an isolated Node process and an HTTPS reverse proxy. These capabilities and administrator permissions are not verified here. Install this folder outside `public_html` and outside existing application directories. Do not modify DealerSync delivery, legacy applications, FTP accounts, cron or inventory.
2. Install the dependencies declared in `scripts/sftp-relay/package.json`. Run only `node preview-service.mjs` under the administrator's supported process supervisor, one process/replica. It binds loopback port 8091 by default (`PORT` overrides it). Never start the package's default `start` command: that runs the import relay.
3. Create a private policy file based on `preview-policy.example.json`. For each approved feed copy exact source ID, dealership ID, host, port, username, remote directory, file pattern and keyword from saved metadata. Do not copy passwords into policy files. Changing a saved connection requires an administrator to review this policy again.
4. Independently verify the SFTP provider's public IP addresses and SHA-256 SSH host-key digest through a trusted administrator/provider channel. Set `allowedIps` and `hostKeySha256` in that feed's policy. Do not trust an unverified first-login key or replace these checks with a broad allowlist.
5. Set `SFTP_PREVIEW_POLICY` to the private policy-file path. Set a securely generated `SFTP_PREVIEW_SECRET` in the process environment and add the identical value to the app through Project Settings → Secrets. Do not send that value in chat, logs or source code. No secret was generated or installed during this repair.
6. Configure a dedicated valid HTTPS `/preview` endpoint to proxy to the loopback process; preserve existing applications and domains. Set that exact endpoint as the app's `SFTP_PREVIEW_URL` through Project Settings → Secrets. The app refuses credentials in URLs, IP-literal URLs, non-HTTPS URLs and redirects. Use private service logs that never record request bodies, signatures, passwords or returned file contents. Configure request/response limits and at least the service's 45-second request allowance.
7. Run a real app test as this dealership's manager or an MFA-verified platform administrator. Verify the filename, byte count, modification time, columns and transformed preview against the intended dealership's file. A missing-file response is not a successful file fetch. Confirm inventory, source status and schedules did not change.
8. App secrets take effect in preview after setup; published app changes and secrets require an explicit reviewed publish. Nothing was published here.

## Paths read during this repair

| Place | Assessment |
| --- | --- |
| SFTP Connection save and Test tab (`SftpFeedSetup`) | Uses dealership-scoped saved metadata and separately stored password; now refuses unsaved connection/password changes before testing. |
| SFTP Mappings fetch | Same authenticated preview function; now uses the same saved-connection guard, while edited mappings remain previewable. |
| General Your feeds Test & preview | Previously sent SFTP requests to the unrelated HTTPS reader. Now sample-only for SFTP and explicitly directs real fetch to the SFTP test section. |
| `testSftpConnection` | Requires exact source/dealer pair, tenant management or platform MFA, saved secret and audit before fetching. Returns only locally authored safe errors; no importer. |
| `fetchSftpPreview` | Signed HTTPS request, no redirects, bounded file and metadata, exact tenant response and signature verification. Now distinguishes hosting/authentication/busy/policy/missing-file errors without relaying arbitrary provider text. |
| Hosted `preview-service.mjs` / `preview.mjs` | Read-only folder/file access with exact policy, public pinned addresses, verified host key, stable-file checks and no importer. Prepared, not deployed. |
| `saveFeedSecret` | Separate authenticated source-scoped secret save; never returns the SFTP password. Permissions unchanged. |
| Optional sample review / `transformSftpPreview` | Local or fetched-byte parsing and validation only; sample review is not a connection test. |
| Scheduled `relay.mjs`, `ingest.server.ts`, public feed receiver | Independent import path, release-locked; no activation or changes. |
| `commit_feed_import` migration definition | Existing import RPC is independent of preview, which never invokes it; runtime database function not queried this turn. |
| Provider labels / feed setup assistant | Corrected obsolete blanket “SFTP isn't available” guidance; hosted preview preparation is distinct from disabled automatic imports. |

## Verification

65 tests across eight SFTP/feed test files passed with two workers. The automatic build entry at 14:39:58 UTC reports build OK. A fresh signed-in Jawad browser check exercised the actual saved-connection test (missing-service result), changed the host without saving, confirmed both Test and Mappings fetch controls were blocked, and restored the original host to re-enable testing. No settings were saved, credentials changed or inventory written. Screenshot: `/tmp/browser/sftp-dec11/missing-service.png`.

Real SFTP login, Cloudways hosting, host-key approval and file retrieval remain unverified until the administrator completes the handoff. “Administrator” here means the person managing the Cloudways server; their identity and access are not visible in this project. Existing owner grants are unchanged; no new owner assignment or administration controls were requested. No publication occurred.