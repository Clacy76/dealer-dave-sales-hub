# vAuto provider-neutral feed preparation — 2026-11-12

## Status: implemented dry-run adapter; authorization and activation pending

DealerSync and vAuto now use the same normalized staged-feed contracts for owner-reviewed CSV or XML. Each dealership source retains its own UUID, rooftop ID, signing credential, header fingerprint, field mapping, photo provenance setting, receipts, retry state and schedule preference. Inventory reads and commits remain dealership-scoped. A source cannot share activation or receipts with another rooftop.

No vAuto API connection, provider ID, production endpoint, filename, schema or live import is asserted. The synthetic XML fields in `src/lib/feeds/vauto.test.ts` are test fixtures only, not a claimed vAuto layout. Public vAuto pages reviewed describe connected inventory solutions but do not establish a third-party export contract for either dealership. The exact authorized export must come from vAuto and the dealer.

The approximately 1 KB July 2026 `vauto_vehicle_import...` file seen on Cloudways is stale and is not used, read, treated as a sample or considered authorization. Cloudways, DealerIQ 1, DealerSync delivery, QXO/SRS/ABC and Google Drive are unchanged.

## Dealer-group rooftop preparation

Rockwall, Sherman and Volkswagen of Richardson now have a ready-to-configure group worksheet in Integrations. The parent organization is a label only, never an access-control or inventory boundary. Each row selects a distinct existing dealership record and separately records its non-secret vAuto account/rooftop ID, pending CSV/XML format, requested authorized pathway and independent schedule preference. Saving requires that store's owner and writes an authorization-pending preparation record; it creates no source, credential, schedule or import. Each row links to that store's own Integrations page for later source creation, mapping and authorized-sample preview. Duplicate dealership assignments are rejected. Rockwall/Sherman data is not required now, and the old July 23 file is never read or imported.

## Implemented

- Integrations has separate DealerSync and vAuto owner-only dry-run sections.
- vAuto owners can select CSV or XML for a new inactive source, enter the exact provider-supplied filename and rooftop DealerID, and choose an independent schedule preference.
- Authorized local CSV/XML files support header preview, field mapping, exact DealerID checks, VIN/stock duplicate checks, full-active/minimum-row/staleness checks, current-dealer comparison and photo URL counting. Rows stay in the browser during review.
- Saving a clean mapping still sets activation to false. The isolated SQL proposal binds source format, activation format and private object extension. Signed XML uses `application/xml` or `text/xml`; CSV remains `text/csv`.
- The onboarding provider-request PDF now asks vAuto for the exact rooftop release, supported CSV/XML format, schema version, full-active semantics, DealerID, photo field/rights, endpoint/transport, secure credential exchange, cadence and approval reference. It remains prepared only and is never submitted automatically.
- The generic Integrations sample-preview picker accepts CSV and XML.

## Required separately for Volkswagen of Richardson and Clay Cooley

For **each rooftop independently**:

1. Obtain written dealer authorization and vAuto/provider approval. Volkswagen of Richardson also retains its confirmed approximately three-hour access-window requirement before any dealer-system access.
2. Obtain an authorized full-active CSV or XML sample and the exact provider DealerID. Do not reuse another store's source, credentials, provider ID or schedule.
3. Establish the authorized delivery mechanism and endpoint. Signed HTTPS push staging is implemented; HTTPS pull remains release-gated and no direct vAuto API permission is claimed.
4. Confirm exact schema/header version, VIN/stock identity behavior, complete-active semantics, refresh cadence, availability rules, and photo URL/redistribution rights.
5. Run the owner-only local dry-run in Integrations and reconcile duplicates, missing DealerIDs, stale files, identity conflicts and photo mappings. A clean dry-run is not import approval.
6. After isolated schema/bucket provisioning and synthetic end-to-end validation, provision that source's signing secret through the existing one-time secure flow. Never send credentials in chat or email.
7. Obtain separate owner approval before source activation, publication or any independent delivery schedule. Missing vehicles remain review-only and photos are not fetched or published by this pipeline.

## Multi-rooftop verification

- 27/27 targeted tests passed at 04:10 UTC, including distinct-dealer enforcement, pending state, credential-field exclusion and prior vAuto/DealerSync isolation checks.
- Type check passed. Signed-in owner preview displayed Rockwall, Sherman and Richardson forms with independent pending states and the old-file warning, with no page errors. No setup was saved and no source was created.

## Verification

- 67/67 targeted tests passed at 04:06 UTC: synthetic XML dry-run and signed staging, exact DealerID and duplicate holds, dealer-scoped reads, one-commit behavior, photo non-fetching, DealerSync regressions, onboarding and no-Google-Drive checks.
- Type check passed and the automatic preview build reported `build OK` at 04:06:31 UTC.
- Signed-in owner preview showed distinct DealerSync/vAuto sections, XML selection, independent schedule preference, stale-file warning and activation locks with no page errors. No source was created.
- The revised isolated SQL proposal has static safety tests. Its added XML rooftop harness scenario was not executed in this turn because the disposable PostgreSQL runtime was unavailable; the proposal remains unapplied.

## Explicitly not done

No vAuto sample was supplied or validated. No Volkswagen of Richardson or Clay Cooley provider authorization was verified. No provider contact was sent. No schema proposal was applied, credential generated, endpoint enabled, schedule created, live inventory imported, Cloudways system touched or app published.
