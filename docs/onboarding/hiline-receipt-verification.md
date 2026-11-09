# DealerSync → Hi Line Motors: receipt verification

**Read-only investigation, November 9, 2026, approximately 06:59 UTC.** No dealer endpoint contacted, delivery generated, file downloaded, job activated, inventory imported, secret read, legacy routing changed or publication performed.

## Identifiers and time boundary

Owner reports DealerSync activated DealerID **`HiLineMotors`**, filename **`dealersync-dealeriq.csv`**, initial push earlier today, daily approximately **01:33 Pacific / 03:33 Central**. These are provider-reported delivery details, **not proof of received bytes**.

At investigation time: November 9 06:59 UTC = November 8 22:59 PST = November 9 00:59 CST. The November 9 daily 01:33 PST run corresponds to **09:33 UTC** and is still ahead. Initial push needs an exact timestamp/timezone and receiver acknowledgment; “earlier today” alone cannot align the event.

## Verified 2.0 evidence

| Check | Actual result |
|---|---|
| Dealer/source | No Hi Line/Hiline dealer in connected 2.0 database. Only Lacy Motors (0 vehicles, 0 feeds) and QA Synthetic Motors (9 vehicles, 1 feed). No dealer records created. |
| Source config | Only QA source: provider `custom`, transport `webhook_push`, format `auto`, **paused**, configured interval 360 minutes. Its URL contains neither exact identifier (URL itself withheld). Mapping: make→make, price→price, stock_number→stock, vin→vin. Not DealerSync daily schedule. |
| Feed history | Five QA runs only. Last success **2026-11-08 22:56:47.866 UTC**, JSON, 2 valid rows, 0 errors; preceding JSON success at 22:56:43.388. Skipped XML at 22:57:31.625, 2 invalid / 0 valid rows. Two failed runs at 22:56:29/35: no valid rows. **No HiLineMotors success/error history established.** |
| Import history | Five QA import records only: `v1.csv`, `v2.csv`, and `QA webhook test (webhook)`. Latest commit 22:56:47.780809 UTC, 2 unchanged rows, no created/updated/conflicts. **No `dealersync-dealeriq.csv` record.** Latest committed QA row count is not Hiline receipt. |
| Webhook receipts | Four receipt rows total; latest **2026-11-08 22:56:46.762461 UTC**. QA-only source exists. No new matching delivery evidence. |
| Storage | Exact filename/dealer substring search of storage object names returned **zero matches**. Existing buckets hold 8 vehicle photos, 1 staff photo and 1 stip document; no contents opened. **Feed bytes/file size unavailable.** Filename search alone cannot rule out differently named/unretained payloads. |
| Runtime logs | Exact filename search of published last-hour logs: no matches. Exact DealerID search across available preview/published last-hour logs: no matches. Backend analytics 00:00–approximately 06:59 UTC: no DealerSync/DealerID/filename matches and no feed-route/history matches. Logs have scope/retention limitations; absence is not proof no request reached another server. |
| Local source/logs | Exact DealerID/filename/DealerSync search found no receiver configuration in available local 2.0 and legacy/Academy source snapshots; no matching delivery in available local preview logs. Source snapshots are not live receiver logs. |
| 2.0 handler | `src/routes/api/public/feeds/$sourceId.ts`, `/api/public/feeds/{source UUID}`, POST only. Hard `LIVE_FEED_INGESTION_ENABLED=false` returns **503 before reading/parsing body or creating history**. The handler is not an SFTP/filename drop. No probe sent. A request to this closed route would not prove file persistence/parse/import. |

### Verdict

**No verified DealerSync bytes or import in DealerIQ 2.0. Legacy receipt remains UNVERIFIED, not “failed” or “received.”** Receiving server/path, byte size, actual parse status, CSV row count, VIN/stock uniqueness, image columns/URLs and last successful Hiline import are **unknown** without authorized receiver-side evidence. Provider notification is insufficient. No external system access was attempted.

## Legacy receiver evidence boundary

Available DealerIQ marketing source captures DMS authorization, not a feed adapter. Academy has a generic credential-keyed inbound `/api/public/feed/{key}` POST/PUT route and VIN-replacement logic, but **no evidence ties HiLineMotors or this filename to that server**. Never disclose the real key URL; do not call it for verification. Academy importer deletes missing inventory from incomplete nonempty uploads; do not replay a file there as a diagnostic.

Source alone cannot establish legacy receiving hostname, SFTP home/chroot path, actual push destination, runtime schedule or byte acknowledgment. Receiver administrator must identify the actual service and logs; it is not safe to assume the 2.0 backend receives what DealerSync calls “DealerIQ server.”

Academy receiver stores only latest-success markers: `public.dealership_feed_keys.last_received_at`, `last_count`, and `public.dealerships.last_synced_at` (`drizzle/migrations/0013_feed_push_keys.sql`). No per-delivery body/file/failure history is evidenced; successful marker updates are not checked by the handler. Academy UI explicitly says FTP unsupported. The following **read-only queries are for the authorized legacy/Academy administrator, not this 2.0 database**, scoped to the confirmed dealer after verifying its local ID; do not select `key_hash` or disclose key-bearing paths:

```sql
SELECT d.id, d.name, d.last_synced_at,
       k.last_received_at, k.last_count
FROM public.dealerships d
LEFT JOIN public.dealership_feed_keys k ON k.dealership_id = d.id
WHERE lower(regexp_replace(d.name, '[^a-zA-Z0-9]', '', 'g')) = 'hilinemotors';
```

A latest-success marker is corroborating application evidence, not proof of this exact filename/bytes/checksum; correlate to provider transfer/HTTP receipt and parser/commit logs. No result from this legacy query is available here, and a zero name match would require the admin to confirm legal/display name and local tenant ID, not invent a tenant.

## Safe next steps

1. Ask DealerSync for redacted delivery receipt: exact send time/timezone, destination **hostname + protocol only** (no key/path credential/query), file byte count/checksum, transfer completion/server acknowledgment or HTTP status, retry/delivery ID. A send log without receiver completion remains unverified.
2. Actual receiving host administrator supplies read-only file metadata/log acknowledgment and parser/import report using the evidence checklist below. Do not change routing or resend to a guessed endpoint.
3. Once receiver bytes are proved, obtain signed permission for an immutable shadow copy, isolated storage/tenant and source dictionary/photo rights. Validate CSV locally; run the existing offline shadow comparison over approved normalized legacy/2.0 snapshots. Current 2.0 feed locks remain closed; real tenant imports remain unauthorized.
4. Preserve Hiline original route/schedule/credentials and all QR/VIN identities. No production reroute/disconnect until explicit owner approval and verified reconciliation; no outbound, public capture or publication.

## Receiver-admin evidence request (not executed here)

Named contact needed: administrator of the **actual DealerSync destination host** / legacy inventory integration operator, plus DealerSync delivery support. Ask owner to identify this contact/service; no credentials in chat.

For file/SFTP delivery, administrator substitutes the **confirmed** non-secret inbox directory. Do not guess a live server or use a credential-bearing URL. These read-only Linux commands illustrate the exact evidence required; server-specific logging/layout must be confirmed first:

```bash
# Confirmed local path only; no remote connection or recursive whole-disk scan.
INBOX='/confirmed/receiver/inbox'
FILE="$INBOX/dealersync-dealeriq.csv"
stat --printf='bytes=%s modified=%y changed=%z\n' -- "$FILE"
sha256sum -- "$FILE"
# Inspect SFTP upload/completion around the provider-reported time (read locally).
journalctl --utc -u sshd -u ssh --since '2026-11-09 00:00:00 UTC' --until '2026-11-09 07:00:00 UTC' --no-pager | grep -F 'dealersync-dealeriq.csv'
```

File mtime/checksum proves a current file only, not exact arrival time or completed import. Verify completed/atomic delivery log and timestamp; a file still being written is not acceptance. SFTP audit may require preexisting internal-sftp operation logging; ordinary SSH logs may show login only. Do not enable/change logging without separate approval. Alternative confirmed Linux locations: `/var/log/auth.log`, `/var/log/secure`, receiver application's import logs. Paths/service names are examples, not discovered facts.

For HTTP delivery, inspect **confirmed** reverse-proxy and application logs for exact filename/DealerID and delivery ID around the supplied timestamp: byte count, status, parser result and commit receipt. Nginx commonly uses `/var/log/nginx/access.log` and `/var/log/nginx/error.log`, but the real path is unverified; Cloud-hosted receivers use their worker/request logs. An HTTP 200 alone may be a landing page response, not accepted inventory. Administrators must redact authorization, query/key paths, cookies and customer data before sharing evidence; do not paste raw logs/URLs.

If an authorized CSV is present on the receiving host, this offline command reports shape/identity/photo-column counts only, no vehicle rows, credentials or image URLs. Administrator chooses the confirmed file path and validates actual column names afterward:

```bash
python3 - "$FILE" <<'PY'
import csv, collections, json, sys, re
with open(sys.argv[1], newline='', encoding='utf-8-sig') as f:
    reader=csv.DictReader(f); headers=reader.fieldnames or []; rows=list(reader)
norm=lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
lookup={norm(h):h for h in headers}
def field(keys):
    return next((lookup[k] for k in keys if k in lookup),None)
vin=field(['vin','vehiclevin','vehicleidentificationnumber'])
stock=field(['stock','stocknumber','stockno'])
def stats(key):
    values=[(r.get(key) or '').strip().upper() for r in rows] if key else []
    counts=collections.Counter(v for v in values if v)
    return {'mapped':bool(key),'blank':sum(not v for v in values),'unique':len(counts),'duplicate_values':sum(n>1 for n in counts.values())}
photo=[h for h in headers if any(k in norm(h) for k in ['photo','image','picture'])]
print(json.dumps({'rows':len(rows),'column_count':len(headers),'malformed_extra_column_rows':sum(None in r for r in rows),'vin':stats(vin),'stock':stats(stock),'photo_column_count':len(photo),'rows_with_photo_values':sum(any((r.get(h) or '').strip() for h in photo) for r in rows)},indent=2))
PY
```

Auto-detected columns and a parsed row count are not full provider-schema/quote/identity/completeness certification. Photo values do not prove matching licensed images or successful loads. No URL fetch is performed. Report missing mappings rather than guessing, validate source dictionary and inventory/status/pricing semantics separately.