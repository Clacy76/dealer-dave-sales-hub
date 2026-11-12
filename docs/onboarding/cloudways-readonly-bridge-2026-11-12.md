# Cloudways legacy receiver → DealerIQ 2.0

## Assessment

Owner reports DealerIQ 1 is on Cloudways and DealerSync already writes daily `dealersync-dealeriq.csv` to `104.236.67.76:/public_html/data`. **No server connection, actual absolute path, file bytes, completion logs or CSV columns were verified here.** No connection to that IP, public-file probe, credential inspection, Drive call, or Cloudways change was performed.

**Safest minimal-change recommendation:** keep DealerSync → existing FTP → DealerIQ 1 exactly as is. Add a separately authorized, read-only bridge on the existing Cloudways application that reads only the completed CSV and sends its bytes over signed HTTPS to DealerIQ 2.0's private shadow staging. This avoids new DealerSync delivery requirements, inbound Cloudways CSV exposure, legacy credential reuse, and arbitrary outbound fetch from 2.0.

```text
DealerSync → existing FTP/file → DealerIQ 1 (unchanged)
                                └ read-only scoped bridge
                                  → signed HTTPS → DealerIQ 2.0 private quarantine
                                    → validate/reconcile → separately approved atomic upsert
```

The bridge recommendation is **not installed or scheduled**. It needs approved Cloudways deployment and 2.0 staging infrastructure first. It is not permission to modify the legacy import job or read other files.

## SFTP pickup vs restricted HTTPS

- **Read-only SFTP pickup:** feasible with a separate approved pickup worker and a separate least-privilege SSH-key identity. Confirm actual hostname/port, host-key fingerprint, application-relative path and firewall access. Never reuse DealerSync's write login or Cloudways master credentials; verify the account cannot write/delete/browse other applications. Cloudways account capabilities must be checked; an ordinary application account may be wider than read-only. If true confinement cannot be provided, do not label it read-only. This app has no implemented live SFTP pickup adapter.
- **Restricted HTTPS endpoint on Cloudways:** feasible only behind authentication before file bytes are returned, a valid TLS hostname/certificate, fixed server-side file mapping, no user-controlled path/query credentials, no redirect, no caching, request/signature expiry, replay/rate limits and per-dealer revocation. The raw `http(s)://104.236.67.76/data/...` file is **not** an authorized endpoint. Do not expose or probe it. DealerIQ 2.0 pull still requires verified DNS/connected-IP enforcing egress; existing direct pull is locked. No Cloudways hostname, endpoint or credential is currently issued.
- **Preferred local bridge → signed HTTPS:** read the same local file with a separate restricted OS identity; outbound TLS only, no public CSV handler. It avoids SFTP/egress provisioning in the app. Confirm Cloudways supports the necessary identity/job/runtime/outbound 443 without modifying the legacy app. If that confinement is unavailable, use a separately approved restricted SFTP pickup service instead.

## Exact missing Cloudways access and permissions

1. Non-secret Cloudways **server/application identity**, DealerIQ 1 application domain and named authorized server administrator. The reported IP is not a verified TLS hostname, SSH port or account.
2. Confirmed **absolute filesystem path** to the CSV. `/public_html/data` may be an FTP-visible relative/chroot path; do not assume it is `/public_html/data` at OS root. Confirm owner/group/read mode and whether the path is within the web document root.
3. Owner-approved read-only evidence access: file stat/bytes plus relevant existing transfer/import completion logs; no customer/lead/QR files, database, master SSH or other tenant data. Credentials/key material must use secure intake, never chat/email. Do not change existing FTP credentials.
4. For SFTP: confirmed SSH hostname/port, verified host key, dedicated pickup public key registration, enforced read-only single-file/inbox confinement, any IP allowlist; private key retained only by the approved pickup service. No host key/port/login has been supplied.
5. For local bridge: approved ability to install a **separate** process/script and job under restricted identity, read the CSV, maintain private bridge-only state/spool outside `public_html`, and connect outbound HTTPS 443. No write permission to legacy CSV, importer, QR/lead data or configuration. Separate installation permission from runtime read permission. No job change is authorized yet.
6. For HTTPS alternative: confirmed existing TLS domain, permission to add a separate authenticated handler/web-server rule, securely provisioned scoped authentication, and vetted 2.0 network egress. Do not move/delete/deny the existing file globally without checking whether DealerIQ 1 depends on it; any discovered public exposure is a separate owner-approved change.
7. Confirm delivery finish evidence (atomic rename, completion marker or existing transfer log), actual export generation time/timezone, full-active semantics, expected row range and exact `HiLineMotors` identity. File-size/mtime stability alone cannot prove a completed upload.
8. Current authorized CSV plus reference same-time inventory snapshot for reconciliation; exact column/photo-rights validation is still missing.

No Cloudways-specific permission capability is claimed as verified. These are the requirements the authorized server administrator must confirm.

## Safe preparation implemented here

- `scripts/cloudways-receipt-evidence.py`: standalone **offline/read-only** local-file evidence tool. The administrator supplies the confirmed absolute CSV path; no guessed server path, network call, credential use, upload, file modification or CSV contents printed. It refuses symlinks, nonregular/empty/>15 MiB files and changing inode/size/mtime. Outputs bytes/hash/stats, explicitly **not completed receipt/import**. Reads may update filesystem access time under the host's mount policy; it does not request permission changes.
- `src/lib/feeds/cloudways.ts`: pure evidence-policy validation binds exact filename and `HiLineMotors`, rejects incomplete/changed/symlink evidence and requires separately verified completed delivery. Even passing evidence never authorizes inventory writes.
- Existing provider-neutral snapshot validation and signed-byte receipt preparation remain reusable; no production adapter or source/credential was provisioned. Existing upsert/QR/manual-override rules remain authoritative.

Administrator example (do not execute on the live server until approved; replace the placeholder with its confirmed absolute path):

```sh
python3 cloudways-receipt-evidence.py --file '/CONFIRMED_APPLICATION_PATH/public_html/data/dealersync-dealeriq.csv'
```

Keep resulting evidence within authorized channels. Hash/stats are evidence of read bytes, not a signature, transfer receipt or real CSV validation. The tool does not parse the CSV or certify its DealerID.

## Activation and precise next action

**Next action:** ask your Cloudways administrator to confirm the application identity, exact absolute CSV path and completion logs, and whether a separate read-only local bridge identity/job is supported. Approve only that inspection scope first and provide a current authorized sample. Alex needs no FTP or credential change; ask only for completion/export metadata clarification if logs cannot establish it.

After that: approve isolated 2.0 staging; implement encrypted per-dealer bridge credentials, immutable private quarantine, durable retry/receipt ledger and source leases/recovery; shadow reconcile real exports; approve Cloudways bridge installation and 2.0 deployment for shadow receipt; only then consider a separately approved live upsert. No deletion/auto-sold/archive from missing rows. Preserve existing vehicle/QR IDs, dealer assignments, leads and conversations.

2.0 address pattern remains `POST https://newlook.dealeriq.co/api/public/feeds/{provisioned-source-UUID}`. **There is no usable HiLine URL/credential yet; existing route is release-locked (503).** Do not substitute the dealership UUID. The eventual bridge uses its own per-dealer HMAC-SHA256 credential and existing timestamp/delivery/signature headers, never a database key or legacy FTP password. Private receipts and final retry contract must be tested before issuance.

**Deployment needed:** separately approved Cloudways bridge installation and 2.0 publish/provisioning. Publishing alone does not unlock ingestion. No personal Drive involvement, legacy delivery change, live read, schema/inventory/customer/role write, purchase or publication occurred. Owner ASSIGNED was verified in the earlier read-only audit; no new ownership grant or admin recovery/MFA test here.

## Actual verification

- **48 tests passed in five files**, including five Cloudways evidence policy tests and existing signed receipt/snapshot/no-personal-Drive/body-bound protections. Fixtures only.
- Python tool executed on a temporary local CSV: bytes unchanged, evidence explicitly not completed delivery/import; symlink and empty file rejected. No server/network/credential used.
- Latest automatic preview compilation **build OK**; no unresolved build error observed. No Cloudways end-to-end, SFTP login, authenticated HTTPS file read, real sample validation, staging persistence or production import test ran because access and infrastructure are not provisioned.