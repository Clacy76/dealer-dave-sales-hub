# DealerIQ file preview for Cloudways (PHP, no SFTP login)

One PHP file on the Cloudways application that already holds the inventory files. DealerIQ's
**Test connection & fetch** calls it over HTTPS; it returns the newest matching file from one approved
local folder. Use this instead of the Node service in `scripts/sftp-relay` when the files live on the
same Cloudways server: no Node process, no proxy rule, no SFTP password leaves DealerIQ.

## Why not direct SFTP from the app (checked Dec 17, 2026)
- The standard SFTP library (`ssh2`) does not load in the app's server runtime: its native add-ons cannot be
  bundled, and without them it stops at `__dirname is not defined`. A plain port-22 connection to a public
  demo SFTP server did open from a local copy of that runtime, so the limit is the library, not the port.
- `159.65.248.5` and `104.236.67.76` did not answer on ports 22, 80 or 443 from the build machine or the
  backend's network, while public SFTP servers answered at once. The app's server has no fixed outbound
  address to whitelist.

## Safety
- Read-only (`fopen rb`); regular files only, no symlinks, never outside the approved folder; 15 MB limit.
- Every request is HMAC-signed, valid for 60 seconds and single-use; the reply is signed too.
- Source ID + dealership ID + saved host/user/folder/filename rule must match `config.php` exactly.
- Never imports inventory, never writes to the folder, never returns paths or system errors.

## Install (Cloudways -> Server -> Master Credentials -> Launch SSH Terminal)
Use the application that holds the files (replace `YOUR_APP`).
```sh
cd /home/master/applications/YOUR_APP
mkdir -p private_html/dealeriq-preview public_html/dealeriq && chmod 700 private_html/dealeriq-preview
# upload preview.php -> public_html/dealeriq/preview.php
# upload config.example.php -> private_html/dealeriq-preview/config.php, then edit localDir
chmod 600 private_html/dealeriq-preview/config.php
ls -l public_html/vauto            # confirm the real folder and put its full path in localDir
```
Signing secret (not the SFTP password): DealerIQ's secure secret form generates it. Paste the same value here:
```sh
nano private_html/dealeriq-preview/preview.secret    # one line, then save
chmod 600 private_html/dealeriq-preview/preview.secret
php public_html/dealeriq/preview.php check           # prints file name, size and date only
```
`check` must print "Secret file: present" and the file you expect.

## Connect DealerIQ
App secrets: `SFTP_PREVIEW_URL=https://YOUR_DOMAIN/dealeriq/preview.php` (a hostname with HTTPS, not an IP),
`SFTP_PREVIEW_SECRET` (same value as `preview.secret`), `SFTP_PREVIEW_MODE=local` (the app then neither reads
nor sends the saved SFTP password). Opening the URL in a browser shows "Not found"; that is correct.

If the server limits which addresses may reach it, HTTPS (443) to this one URL must be open to the public
internet: the app has no fixed address. The signature, not an IP list, is what protects the endpoint.
