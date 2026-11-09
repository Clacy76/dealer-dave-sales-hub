# Hiline Motors — shadow-feed implementation and discovery

**November 9, 2026 • STAGING ONLY • NO LEGACY CHANGE / NO FEED FETCH**

Demo capability is available now: Inventory → Demo Inventory Manager → Load Demo Inventory (14 browser-only fixtures). This feed work is separate from demo storage and Volkswagen's signed three-hour onboarding requirement.

## Read-only inspection: what is actually known

| Evidence | Verified source / limitation |
|---|---|
| DealerIQ 2.0 connected backend | Read-only counts: Lacy 0 vehicles / 0 feeds; QA Synthetic Motors 9 vehicles / 1 feed. **No Hiline tenant or configured Hiline feed here.** No tenant created, no secrets read, no shared writes. |
| Accessible legacy DealerIQ snapshot | `src/routes/agreement.$token.tsx`, `src/utils/agreements.functions.ts`, `drizzle/migrations/0003_agreement_onboarding.sql`: captures signed DMS/provider authorization details. **Not a feed connector.** No Hiline-specific importer/provider/mapping/schedule found. No private authorization account values read. |
| Academy source snapshot (read-only) | `src/routes/api/public/feed.$key.ts`: generic inbound POST/PUT CSV/JSON receiver; credential-bearing path not reproduced or called. Source implementation limit 10 MiB, not a certification of safe received-byte enforcement. `src/lib/inventory.ts`, `src/lib/feed-sync.ts`: parser/maps make/model plus year/trim/color/VIN/stock/price/mileage aliases. No Hiline-specific configuration found. |
| Current destination | Academy has an inbound inventory receiver capability, but **Hiline's actual production destination is unverified**. Do not infer it from code or reroute a provider. DealerIQ marketing snapshot has no inventory feed connector. |
| Provider / format / schedule | **UNVERIFIED**. Academy supports CSV/JSON and has `feed_url`/`last_synced_at` schema fields; no visible poller/schedule proved. External provider push/schedule and stored values were not inspected. Source support is not proof of active configuration. |
| Photo URL fields | Academy feed mapper has **no photo URL mapping**; reference photography is model-level training imagery, not VIN-specific inventory. DealerIQ 2.0 likewise has no options/photo URL CSV target. Actual Hiline image columns, rights, refresh and signed expiry are unverified. |
| Identity continuity | Academy matches existing rows by uppercased VIN; VIN-less rows insert anew, no stock fallback dedupe. DealerIQ 2.0 requires VIN-first/stock conflict review through atomic import RPC and permanent id/public_token. Actual Hiline old QR token/URL→VIN/stock export is missing. Marketing QR graphic is a simulated example, not identity evidence. |
| Destructive legacy behavior | Academy `replaceInventory` deletes rows absent from incoming VIN set, including VIN-less rows; partial nonempty input may remove existing rows. Duplicate VIN reconciliation/completeness validation not demonstrated. **Do not reuse this deletion algorithm or send test data to Academy.** |

Only code snapshots and this project's safe aggregate counts were inspected. No runtime legacy database access, private configuration values, feeds, dealer systems or schedules were queried. Absence in source does not mean Hiline has no feed elsewhere; its actual integration location is a discovery blocker.

## Implemented now — offline comparison, not a pretend live adapter

- `src/lib/feeds/shadow-compare.ts`: pure same-dealer snapshot comparison; real VIN/non-DEMO stock requirement, duplicate VIN/stock rejection, mixed-tenant rejection; count, stock, price, status and photo-path differences, missing/extra VINs, missing-image counts. Incomplete snapshots force HOLD; absence never implies sold/deleted. Source objects remain unchanged.
- `scripts/compare-shadow.ts`: **local files only**, no network or database writes. Run `bun scripts/compare-shadow.ts /tmp/approved-legacy.json /tmp/approved-shadow.json`. Both files must be explicitly authorized normalized inventory exports in approved local storage, not credentials/customer files.
- Six tests verify repeat deterministic comparison/no mutations, tenant separation, demo/duplicate rejection, concrete price/status/stock/image mismatches, signed URL query rotation, and incomplete/missing inventory HOLD. A successful report says **MATCH_NOT_LAUNCH_APPROVAL**, never GO.
- Output does not contain photo URLs or credentials; URL queries are ignored for path comparison. This does **not** prove image contents match, URLs are safe to fetch, rights exist or images load. Exact VIN-linked photo verification remains a separate test; same path can change contents. No fetching in this utility.

Normalized local format (values below are example structure, not actual Hiline data):

```json
{
  "dealership": "approved-isolated-dealer-key",
  "complete": true,
  "vehicles": [
    {
      "dealership": "approved-isolated-dealer-key",
      "vin": "1HGCV1F50MA123456",
      "stock": "H001",
      "price": 24950,
      "status": "available",
      "photos": []
    }
  ]
}
```

This utility is operator-run, not yet an in-app feed comparison page. Its input format is normalized; a Hiline-specific converter cannot be verified until the authorized source mapping is supplied. Compare tool repeatability is **not** certification of provider/import exactly-once delivery.

## Parallel/shadow design — approval required before activation

1. **Discover without disruption:** owner identifies actual existing integration project/service and verified dealer/provider contacts. Read existing redacted configuration/export with approval: provider, protocol/source, destination service, CSV/JSON/XML dictionary, delta/full semantics, cadence/timezone, pagination, counts, credentials reference (not values), photo fields and old QR mappings. Do not test credential endpoints early.
2. **Permission:** obtain signed read-only copy/shadow rights, image licensing/storage scope, short-lived credential intake through Project Settings → Secrets in confirmed isolated environment or approved vault; never chat. Provider must approve duplicate delivery/read load; no customer/DMS write-back scope.
3. **Isolation first:** distinct confirmed Hiline tenant in an approved isolated backend/storage; never QA, Lacy or Volkswagen tenant, never demo records. Confirm existing tenant before creation. Owner/manager/inventory-staff/salesperson/other-tenant denies, authorized legacy comparison permissions and backup evidence required.
4. **Copy, don't redirect:** retain original destination and schedule. Prefer dealer/provider-approved immutable export copy delivered separately to isolated staging. Any second network subscription/poll requires explicit approval and vetted egress; current hard gate stays off. No modification to original webhooks, source URL, credentials, schedule or dealer master.
5. **Validate/dedupe:** pin source schema/mapping version, dealer source id, export timestamp/checksum and delivery id. Reject partial/duplicate/conflicted/different-dealer feeds. Map VIN/stock/year/make/model/trim/price/status with explicit null semantics; options/photos technical gaps separately implemented/tested or approved manual handling. Deduplicate delivery before commit, retry same batch identity, atomic `commit_inventory_import` only. Preserve vehicle ids/public tokens and manual overrides. No delete/sold inference from absent rows; clean complete snapshot required for missing flags.
6. **Shadow report:** compare contemporaneous legacy and 2.0 normalized snapshots offline; price/currency/type/status translations documented, zero unexplained VIN/stock/count/price/status differences. Photo paths compared plus exact VIN-specific rights/load/expiry/content checks separately. Track intentional missing-image exceptions; label Photo unavailable. Provider cadence/timing drift must explain permitted differences; never silently accept them.
7. **Pilot:** manager selects ten real authorized vehicles, staging QR/Dave/role/consent/handoff tests per Volkswagen acceptance standard; public QR submit remains blocked pending inquiry migration. Verify all old QR destinations and permanent mappings before any production print. No customer lead capture, SMS/email, auto-followup or credit.
8. **Monitoring/fallback:** record last received and accepted batch, expected cadence vs lateness, declared/parsed/saved counts, duplicate/error/conflict/missing-price/photo counters, tenant denials, image failures. Alerts redacted and destination approved/tested; avoid claiming delivery before tested. Bad/incomplete feed = reject and retain last reconciled snapshot labeled stale, no status/pricing availability claims from stale data. Never fetch an arbitrary fallback URL.
9. **Stop/rollback shadow only:** keep live feeds gated off; disable shadow source/schedule, fence retries, revoke shadow-only credentials, retain logs/diff. Legacy continues unchanged. Recover isolated backup or approved corrective import with permanent ids/tokens preserved; no one-click undo claimed, no blind shared cleanup. Do not revoke a credential used by legacy.
10. **Cutover is a separate decision:** explicit written Curtis/dealer/provider approval after verified reconciliation, stable QR destination/legal/security/monitoring and recovery tests. Until then **never reroute/disconnect Hiline production feed**. No publishing/DNS or Academy/marketing/legacy edits.

## Concrete remaining blockers

**Dealer/discovery:** actual integration location; named Hiline signer/provider/operator; signed shadow permissions; exact provider/source/format/current destination/schedule; authorized complete legacy/export + old QR mapping; licensed exact VIN images; approved access window and secure credentials reference. None established by inspected code.

**Technical:** approved isolated backend/storage; unapplied shared RPC/inquiry remediation; vetted connected-IP egress and live adapter; options/photo ingestion mapping; full role-account read-back; real-snapshot/provider replay/delivery-id integration tests; backup/recovery, redacted monitoring and legal approval. Dispatcher/provider idempotency remains unresolved; outbound remains off even if feed rehearsal succeeds. See `docs/remediation/sprint-results.md`. No feed activation migration or shared seed performed.