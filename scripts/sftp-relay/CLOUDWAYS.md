# Cloudways SFTP preview (required for Test connection & fetch)

> **Checked Dec 17, 2026.** If the files are on this same Cloudways server, prefer the PHP endpoint in
> `scripts/cloudways-preview` (no Node process, no proxy rule, no SFTP password sent). Corrections to the steps below:
> the `hostKeySha256` in `preview-policy.cloudways.json` has not been verified by anyone, so confirm it on the server before use;
> and `SUPABASE_SERVICE_ROLE_KEY` is never added by hand on Lovable Cloud, the app's server already has that access.


## Verdict: the app cannot open SFTP itself

| Check | Result |
| --- | --- |
| Lovable Cloud / app server → outbound TCP **port 22** | **Not supported.** The app runtime has no `ssh2` dependency and deliberately blocks direct egress (SSRF / DNS-rebinding rules). |
| SSH/SFTP libraries in the main app | **Absent.** Only this folder (`ssh2-sftp-client`) opens SFTP. |
| Reuse passwords from `feed_source_secrets` | **Yes.** The browser never sees the password. The authenticated app server reads it with the service role and sends it only in a **signed** HTTPS request to this preview process. |
| Cloudways IP whitelist vs Lovable | Irrelevant for direct SFTP (Lovable never dials :22). If you whitelist SSH clients, allow **this Cloudways server itself** (and any admin IPs). The app only needs **HTTPS** to your `/preview` hostname. |

**Configured the way you want:** save host IP / user / password / port 22 in DealerIQ. Deploy this lightweight HTTPS `/preview` API **on the same Cloudways server** that holds the files. The app talks HTTPS → Cloudways preview → local SFTP to `host:22`. No Render. No DB migrate. No credentials in the frontend.

## What to install on Cloudways

Upload **only** these (outside `public_html`):

- `preview-service.mjs`
- `preview.mjs`
- `lib.mjs`
- `package.json`
- `preview-policy.cloudways.json` → rename/copy to a private `preview-policy.json`
- optional: `get-host-key.mjs`

Do **not** install or cron `relay.mjs` for this request (that is scheduled import, separate and release-gated).

## One-time setup (Cloudways SSH as master)

```sh
# Example paths — adjust application id
mkdir -p /home/master/applications/YOUR_APP/private_html/dealeriq-sftp-preview
cd /home/master/applications/YOUR_APP/private_html/dealeriq-sftp-preview
# upload the files above, then:
npm install --omit=dev
cp preview-policy.cloudways.json preview-policy.json
chmod 600 preview-policy.json
```

### 1. Host key (required)

```sh
node get-host-key.mjs 159.65.248.5 22
```

Paste the printed 64-char hex into `preview-policy.json` → `hostKeySha256`.  
`allowedIps` must include the exact public IP that DNS/IP for `host` resolves to (for an IP host, that IP itself).

### 2. Policy must match saved DealerIQ SFTP settings exactly

For each feed, copy from Integrations → SFTP (saved values):

- `sourceId` = feed id  
- `dealershipId`  
- `host`, `port`, `username`, `remoteDir`, `filePattern`, `matchKeyword`  

**Never put the SFTP password in the policy file.**

### 3. Shared secret (not the SFTP password)

```sh
openssl rand -hex 32
```

Set the same value in:

1. Cloudways process env: `SFTP_PREVIEW_SECRET=...`
2. App secrets: `SFTP_PREVIEW_SECRET=...` (identical)

### 4. Run the process (loopback)

```sh
export SFTP_PREVIEW_SECRET='…'
export SFTP_PREVIEW_POLICY=./preview-policy.json
# default bind 127.0.0.1:8091 — correct behind Cloudways nginx
npm run preview
```

Keep it under Supervisor / PM2 / “Application → Node” so it restarts. One replica only (replay nonce store is in-memory).

### 5. HTTPS reverse proxy on your Cloudways domain

The Node process only accepts `POST /preview` on loopback. Public URL may use a prefix if nginx **rewrites** to `/preview`:

```nginx
location = /sftp-preview/preview {
  proxy_pass http://127.0.0.1:8091/preview;
  proxy_http_version 1.1;
  proxy_read_timeout 45s;
  proxy_request_buffering on;
  client_max_body_size 16k;
}
```

App secrets (hostname required — not a raw IP):

```text
SFTP_PREVIEW_URL=https://YOUR_CLOUDWAYS_DOMAIN/sftp-preview/preview
SFTP_PREVIEW_SECRET=<same as above>
SUPABASE_SERVICE_ROLE_KEY=<needed so the app can read feed_source_secrets>
```

The app rejects `http://`, IP-literal hosts, credentials-in-URL, and redirects.

### 6. Test from DealerIQ

1. Save host / port 22 / username / password / folder / pattern.  
2. Manager (or MFA platform admin) → **Test connection & fetch**.  
3. Expect filename, bytes, rows, column preview. Inventory must not change.

## IP whitelisting checklist

| Layer | What to allow |
| --- | --- |
| Cloudways **SSH/SFTP** whitelist | Admin IPs + optionally this server’s own public IP if self-connect to `159.65.248.5:22` fails |
| Cloudways **HTTP / WAF** | App egress IPs if you lock HTTPS; or leave `/sftp-preview/preview` reachable only with valid HMAC (401 without it) |
| App → Cloudways | Outbound **HTTPS 443** only |

If Test says destination not approved / host key not approved → fix `allowedIps` / `hostKeySha256` / policy match.  
If Test says connection service not configured → app secrets missing.  
If Test says server admin access not configured → `SUPABASE_SERVICE_ROLE_KEY` missing.

## Security summary

- Frontend never receives the SFTP password.  
- Preview is read-only, ≤15 MB, signed request/response, no importer.  
- Policy pins source + dealership + host key + public IPs.
