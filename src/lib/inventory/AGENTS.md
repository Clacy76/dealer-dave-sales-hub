# Inventory identity checks
- Review counts are pure and never authorize writes; exact HiLineMotors DealerID checks prevent mixed-rooftop CSV imports in the Hiline review flow.
- CSV photo URL columns are detected but never fetched or represented as imported; approved private photo storage remains authoritative.
- VIN checksum/year-code checks are advisory pure functions, not proof of issuance or attribute decoding; CSV preview never rewrites identifiers or changes existing commit behavior.- Website scraping (`scrape.functions.ts`) reads public https pages via the Firecrawl connector after a can_edit_inventory check, returns rows for review only, and commits through commit_inventory_import (upsert) — never deletes or guesses VINs.
