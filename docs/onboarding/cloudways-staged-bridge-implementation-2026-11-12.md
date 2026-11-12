# DealerSync staged bridge — implementation and owner checklist

Status: **code and isolated synthetic tests complete; production ingestion blocked**. No schema, bucket, credential, schedule, Cloudways file, legacy job, live inventory, publication or production domain was changed.

## Built

- `src/routes/api/public/feeds/$sourceId.ts`: signed raw-CSV receiver; global release lock remains `false`. Requires source mtime, per-source HMAC, active full-snapshot source and staged activation.
- `src/lib/feeds/staged-ingest.server.ts`, `staged-supabase.server.ts`, `staged.ts`: bounded UTF-8 receipt, SHA-256 identity, private `feed-quarantine` upload/read-back, exact-header approval, dealer scoping, VIN/stock validation, full-snapshot/missing-ratio holds, lease-fenced processing and one atomic commit path.
- `docs/remediation/04-dealersync-staged-feed.sql`: **unapplied isolated-staging proposal** for owner-only mapping reviews, durable receipts, unique delivery/content IDs, retry/lease fencing and atomic import+receipt completion. Authenticated roles receive owner-scoped SELECT only on new tables; activation and processing functions are service-role only.
- `src/lib/feeds/staged-feed.functions.ts`: authenticated owner-only status/review functions. Mapping edits always save inactive; activation separately requires the release gate, active approved source and `aal2`.
- `src/components/feeds/CloudwaysBridgeSetup.tsx`: owner-only local CSV review, editable mapping, full-active and consent confirmations, optional photo-column provenance, inactive review save and receipt status. Review rows stay in the browser; saved configuration contains settings/headers/mapping, not vehicle rows.
- `scripts/cloudways-bridge/`: standalone PHP CLI package (`dealersync-push.php`, `config.example.php`, `test.php`). It reads only `dealersync-dealeriq.csv` with `rb`, refuses symlinks/changing/oversize/non-UTF-8 files and unexpected headers, signs exact bytes, verifies TLS, uses deterministic retry IDs and writes only its private receipt state. It is not installed or scheduled.
- `tests/sql/dealersync_staged_local_test.py`: disposable PostgreSQL acceptance scenarios; no shared database connection.

Existing `commit_inventory_import` remains the importer. It updates permanent vehicle rows in place, respects `manual_overrides`, and does not mutate QR tokens, leads, conversations, assignments or photo rows. Missing vehicles can only receive `missing_since` for review after a clean snapshot; this pipeline never archives, deletes or marks them sold. Photo URLs are validated/counted as provenance only; no photo fetch, approval or publication is implemented, so existing photos are untouched.

## Verification completed

- TypeScript check: passed.
- Targeted feed suite: **65/65 passed in 8 files** at 2026-11-12 03:55 UTC (11 staged-ingest tests, 7 SQL/bridge static tests, and 47 existing feed/onboarding tests).
- PHP 8.3: both files lint clean; local fixture passed byte-preserving read, exact headers, deterministic delivery and HMAC.
- Disposable PostgreSQL 16: owner/non-owner checks, inactive mapping, idempotent delivery/content, conflicting retry rejection, 8-worker single lease, atomic one-time import+receipt, held-validation denial, deferred retry, stale-worker fencing and zero synthetic vehicle writes all passed.
- Signed-in owner preview: Cloudways bridge and activation-locked state visible; no browser page errors and no settings changes. Receiver returned HTTP 503 while locked.
- These are synthetic/isolated checks, not Cloudways connectivity, a real DealerSync import, real 29-column mapping approval, deployed storage or production scheduling.

## Minimum owner actions for first live end-to-end validation

1. **Confirm an isolated staging backend is approved.** I can then apply `04-dealersync-staged-feed.sql` there and provision the private 15 MiB `feed-quarantine` bucket. Do not apply it to the shared backend.
2. In the isolated preview, open **HiLine → Integrations → Cloudways read-only bridge**. Create an inactive DealerSync source, select the authorized real CSV, choose its actual photo column, review all **29 real headers**, set the dealer minimum/missing thresholds, confirm authorization, and save the inactive mapping. The earlier 233-row run is useful evidence but is not an approved header list here.
3. Have the Cloudways administrator confirm the **absolute OS path**, the daily completed-upload window/timezone, and approval to install this separate package outside `public_html`. No DealerSync/FTP/legacy cron change is needed. The writable SFTP account password is not used.
4. After isolated receiver deployment and owner approval, provision one per-source signing secret through the existing one-time secure credential control. Copy it directly into the Cloudways private `config.php`; never send it in chat/email or put it in `public_html`. Supply the provisioned source UUID and exact reviewed headers in that config.
5. Install only `scripts/cloudways-bridge/` in a new private DealerSync application directory. Example layout (replace the confirmed application root):

```sh
mkdir -p /CONFIRMED_APPLICATION_PATH/private/dealeriq-bridge
# Copy dealersync-push.php and test.php there; copy config.example.php to config.php.
chmod 700 /CONFIRMED_APPLICATION_PATH/private/dealeriq-bridge
chmod 600 /CONFIRMED_APPLICATION_PATH/private/dealeriq-bridge/config.php
php /CONFIRMED_APPLICATION_PATH/private/dealeriq-bridge/test.php
php -l /CONFIRMED_APPLICATION_PATH/private/dealeriq-bridge/dealersync-push.php
```

6. First run the receiver against a **synthetic dealership/source in isolated staging**, then run the PHP CLI manually once against an authorized test CSV. Confirm one stored receipt, one import, and a repeated run returns `duplicate` without another import. Check changed headers, wrong DealerID and a changed body with the same delivery ID all fail closed.
7. Only after that evidence, give separate final approval for HiLine activation and publication. Then submit/approve the source, complete MFA activation, and schedule the bridge **after the confirmed stable DealerSync window**. Example cron template only—replace paths and choose the time from verified server timezone/logs:

```cron
30 4 * * * /usr/bin/php /CONFIRMED_APPLICATION_PATH/private/dealeriq-bridge/dealersync-push.php >> /CONFIRMED_APPLICATION_PATH/private/dealeriq-bridge/state/bridge.log 2>&1
```

Do not enable that cron during code installation. Publishing alone does not activate ingestion; activation alone does not create a Cloudways schedule. Legacy DealerSync delivery and DealerIQ 1 remain unchanged throughout parallel validation.
