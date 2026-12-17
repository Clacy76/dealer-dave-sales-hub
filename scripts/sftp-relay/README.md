# DealerIQ SFTP relay + Cloudways preview

The app **cannot** open outbound SFTP (no SSH library; egress to port 22 is blocked by design).
For **Test connection & fetch**, deploy the lightweight HTTPS preview on **Cloudways** — see [CLOUDWAYS.md](./CLOUDWAYS.md).

The optional scheduled `relay.mjs` below is a separate import path (release-gated). It is not required for connection tests.

## Safety
- One entry per dealership feed. Each entry posts only to its own `sourceId` with its own signing key; the app takes the dealership from the feed record, never from the relay.
- The app rejects deliveries unless the feed is **owner-approved, active, "Full inventory file"** and live feed imports are switched on (until then you get HTTP 503 or 404). Drafts never import.
- Read-only on the SFTP server. Files over 15 MB are refused. A file still changing is retried next run.
- Retries of the same bytes reuse the same delivery id, so they are not imported twice.
- Passwords and signing keys come from environment variables, never from config.json.

## Setup
1. In DealerIQ → Integrations → SFTP inventory feed, save the feed, then on **File** click **Create relay signing key**. Copy the feed id and the key (shown once).
2. `npm install`, copy `config.example.json` to `config.json`, add one entry per dealership.
3. Export the env vars named in each entry (`passwordEnv`, `signingSecretEnv`).
4. Run `node relay.mjs` by hand once, then schedule it, e.g. cron `17 * * * *`.

## App-driven read-only connection test (separate from imports)

`preview-service.mjs` is an authenticated HTTP service for the app's **Test connection & fetch** button. It lists the approved SFTP folder, chooses the newest regular matching file, checks that it is stable, downloads at most 15 MB, and returns signed UTF-8 bytes to the authenticated app server for parsing. It never calls an inventory importer, changes a source status, writes to SFTP, or retains the file on disk. Draft feeds may be tested without being activated.

Deployment is required; saving an SFTP form does not install this service:

1. On an owner-controlled Node server install this folder's dependencies. Copy `preview-policy.example.json` to `preview-policy.json`. For each feed enter its exact source ID, dealership ID, host, port, username, remote directory, pattern and keyword from saved metadata. Never use name-based tenant matching.
2. Independently verify the server's SHA-256 host-key digest (64 lowercase hex characters) and public destination IPs with the SFTP provider. Put them in `hostKeySha256` and `allowedIps`. Empty values fail closed; the service does not trust a key learned on its first connection. If DNS changes or saved settings change, an owner must review the policy again.
3. Set `SFTP_PREVIEW_SECRET` securely on the service and in the app's project secrets. Set the app's `SFTP_PREVIEW_URL` to the service's exact HTTPS `/preview` endpoint. No passwords in policy files: the app reads the source-specific saved password only after checking the caller and sends it over signed HTTPS.
4. Run `npm run preview` as a supervised single process behind a trusted HTTPS reverse proxy. It listens on loopback port 8091 (or `PORT`). Set proxy upload/response/time limits and do not log request bodies, credentials, auth headers or response file bytes. Request authentication expires after 60 seconds; replay tracking is process-local, so do not run multiple replicas without a shared replay store. No redirect is followed by the app.
5. In the selected dealership, save settings and password and press **Test connection & fetch**. The app checks the source and dealership pair, manager authority (or verified platform admin plus MFA), records the test, and returns filename, time, row count and column mapping only. The password and full file are not returned to the browser.

This code is prepared, not hosted or activated by a repository change. A real SFTP login/host-key/permissions check remains required after deployment. The existing scheduled-import relay and live-feed safety gates are unchanged.
