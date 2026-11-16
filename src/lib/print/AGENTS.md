# General signage architecture
- General signs use separate dealer-scoped signs, destinations, scans and immutable jobs, preserving the vehicle QR and print pipeline.
- Manager-approved exact dealer URLs and owner-confirmed stable public origins gate production; anonymous resolver returns only public labels and an approved destination, never customer records.
- Uploaded sign media stays inside dealer-scoped designs; fixed black/white QR includes four-module quiet zones and export validation is repeated in database triggers.
- Addendum line items live in dealer-scoped `vehicle_addendum_items` and are copied into print snapshots by `create_print_job`; totals are pure functions in `src/lib/print/addendum.ts` that never estimate missing prices. Designed templates use an `elements` array mirrored to legacy QR fields so existing server guards still apply.
- Dealership-wide Dave QR (`DealershipDaveQr`) is a thin generator over existing signage signs/destinations/`signage_export`; printed links use only an owner-confirmed https origin passing `printableOrigin` (never preview/localhost), and signs carry no vehicle or salesperson attribution.
