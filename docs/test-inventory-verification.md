# Supplied test inventory — read-only verification

Checked November 9, 2026, approximately 07:51–07:56 UTC. No import, record change, feed activation, chat start, public QR visit, export, printing or publication.

## File received, not imported
`sample-inventory.csv`: 813 bytes, 10 rows, 9 columns. SHA-256 `10b69d12ab86c4730356e672bab459cc68b2b2d9544b10e7be3dc7b18dc8d503`. This is the supplied test file, not a verified dealer feed. The upload has no tenant/provider/source identifier. No matching import filename/hash or any of its 10 VIN/stock identities exists in the connected database. Upload receipt is confirmed; database import is not.

| Stock | Year | Make/model | Trim | Price |
|---|---:|---|---|---:|
| F1001 | 2024 | Ford F-150 | XLT | $48,995 |
| T1002 | 2023 | Toyota Camry | SE | $27,850 |
| C1003 | 2023 | Chevrolet Silverado 1500 | LT | $44,500 |
| H1004 | 2023 | Honda CR-V | EX-L | $33,490 |
| E1005 | 2023 | Tesla Model Y | Long Range | $39,900 |
| T1006 | 2023 | Toyota RAV4 | XLE | $31,200 |
| F1007 | 2023 | Ford Mustang | GT | $41,750 |
| M1008 | 2023 | Mercedes-Benz C-Class | C 300 | $43,900 |
| L1009 | 2023 | Lexus RX | 350 | $52,800 |
| J1010 | 2023 | Jeep Grand Cherokee | Limited | $42,300 |

Ten unique stock numbers and VIN strings; all 17-character VINs pass the existing syntax validator. **Eight fail North American check-digit calculation** (all except M1008/L1009). F1001's tenth-character `P` corresponds to 2023 in this cycle, but supplied year is 2024. Passing checksum does not verify VIN issuance or make/model/trim. No authorized VIN decoder was called; those attributes remain unverified. Test identifiers resemble real VINs, so avoid representing them as genuine inventory.

No photo/image URLs, photo files, availability, condition, tenant ID or QR destination fields are provided. Price/mileage parse numerically. No 2021 Honda Accord exists in this upload.

## Existing database, separate older fixtures
Only two dealer tenants: **Lacy Motors: 0 vehicles / 0 imports**; **QA Synthetic Motors (test data): 9 vehicles / 5 import records**. Latest QA import was November 8, 22:56:47 UTC, `QA webhook test (webhook)`, 2 unchanged rows. Last created vehicle November 9, 03:47:44 UTC. No HiLine/VW tenant or newly supplied sample import is evidenced.

Older QA rows: T100 2021 Honda Accord EX-L $22,500; T101 2018 Toyota Corolla LE $14,900 (pending); T102 2024 Ford Fusion SE $28,900; M500 2020 Chevrolet Tahoe $41,000; QAWH1 Honda and QAWH2 Toyota lack year/model/trim, $19,999/$20,999; three 2024 Honda CR-V fixtures (QRQA-USED $22,000, QRQA-NEW $33,000, QRQA-SOLD $19,000). Six CSV-sourced, three manual. All specifications are unverified.

No duplicate normalized VIN, stock or public token groups. No cross-tenant photo, vehicle-location, vehicle-import or customer-vehicle joins in inspected rows. Five vehicles lack VIN; four of five stored VIN strings fail checksum. T100's year conflicts with VIN year code (`3`, 2003 cycle), T102's with `A` (2010 cycle); no facts were corrected automatically. Five import records include repeated files/unchanged upserts, not 15 distinct vehicles. Older v2 import has recorded row errors and one conflict.

## Photos
Six private storage objects exist across five QA vehicles; four vehicles have no photo association. All six object paths match their dealer/vehicle IDs; bytes and JPEG metadata present. No public inventory image-URL field exists; URLs are short-lived authenticated signed storage reads, so none are printed here.

- T100: two 2,527/2,529-byte JPEGs, one approved. Prior photo diagnosis identified solid-color test swatches, not Honda photographs. Current owner dashboard reverified exact T100 title and **Photo unavailable / TEST inventory**, no substituted photo. Approval is not proof of provenance.
- T101/T102/M500/QAWH2: four captioned SYNTHETIC SAMPLE objects, all unapproved, 146,971–169,927 bytes. Same sedan illustration is used for Corolla/Fusion; illustrative, not VIN-matched photography.
- No real exact-vehicle photograph verified, either for supplied file or older fixtures.

## Dave and QR/print
Owner's authenticated Dave Studio inventory selector reads **8 unsold QA vehicles plus its empty option**; sold CR-V excluded. New uploaded 10 cannot be retrieved because they are not stored. No test chat/session/lead created.

Deployed public Dave inventory function inspected, not invoked: dealer-scoped, available/public-visible/nonmissing and freshness filtered. QA settings enabled in **test-only** mode with 48-hour freshness. Only two QA CR-V rows satisfy available/public-visible; this is query eligibility, not a verified customer chat. Public QR submission remains hard-disabled. No session secret inspected or generated.

Zero print connections and zero vehicle destination mappings; no production-ready verified destination. Local existing QA 5160 draft selected, T100 chosen, synthetic TEST mode retained and **Actual-size preview only**: 66.675 × 25.4 mm label, 3 × 10 Letter sheet, 22.4 mm square QR with four-module margin. Browser proof decoded to `https://synthetic.invalid/TEST/...` locally, never visited. No saved print job requested; 10 existing historical jobs remain. Physical printer accuracy/stable public origin/phone scan are not verified.

## Safe staging improvement
Added pure `src/lib/inventory/integrity.ts` + four tests; CSV preview adds check-digit/year-code advisories without rewriting data, changing existing validation/commit semantics or blocking other workflows. Supplied file shows 10 syntax-ready rows / 0 duplicates / **9 advisories** (8 checksum + 1 year mismatch). No Import button clicked. Changed only advisory module/tests, CSV preview, architecture note and verification docs/roadmap.

46 targeted inventory/QR/print tests across seven files passed; latest preview build OK. Actual CSV preview, dashboard fallback, Dave selector and decoded local QR proof verified. Browser blocked existing background alert-sweep/notification writes and unrelated head-count requests for this read-only run; zero import/print/chat/outbound actions. Screenshots: `docs/inventory-verification/screenshots/` (no customer data copied there).

## Recommended next steps / launch blockers
1. Confirm approved isolated TEST backend/tenant before any seeding; the upload is not an import authorization into shared/live tenants.
2. Keep fixtures conspicuously TEST with non-real identities, or supply authorized real VIN/stock and decoder/source reconciliation. Do not silently fix checksum digits or claimed years.
3. Supply rights-cleared exact-stock/VIN photos and provenance, availability and condition. Existing CSV importer has no photo-URL intake; use scoped photo management/approval until authorized ingestion is implemented.
4. Resolve old incomplete QA fields/conflict before presenting them as real. Leave old records intact now.
5. Production QR needs verified destinations and stable owner-approved published domain. Feed authorization/SSRF protections, atomic outbound leases, public document safety/legal review and corporate controls remain unresolved; nothing enabled by this verification.