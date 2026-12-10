# DealerIQ SFTP relay

The app cannot open SFTP connections, so this small Node script runs on a server you control.
It picks up each dealership's newest matching file and sends it to that dealership's feed.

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
