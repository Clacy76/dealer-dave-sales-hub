# Hi Line "Website chat opens" — 2026-11-23 (preview only)

Live launcher: hilinemotorsinc.com (DealerSync site) loads `https://newlook.dealeriq.co/hiline-dave.js`; live copy was byte-identical to repo before this change. DealerSync only hosts the script tag; no DealerSync change needed.

Built: launcher sends one event on first open per page load (random per-load id, no cookies/email/URL/VIN; only dealer, visit id, vehicle-page yes/no), retries up to 3x with same id. Receiver `/api/public/website-chat/open`: exact reviewed origin + dealer match, 256-byte cap, strict fields, gate `WEBSITE_CHAT_OPENS_ENABLED=false` (503). Storage proposal `docs/remediation/09-website-chat-opens.sql` (NOT applied): site activation row, dealership/day totals, 1-day dedupe, 120/min/dealer limit, service-role only. Report box on dealer and Super Admin Website Chat Analytics shows "Not active yet" until enabled; no backfill.

Verified: local throwaway Postgres (rejected before activation, counted, retry duplicate, wrong origin/dealer rejected, anon denied, rate limited); 8 endpoint tests; desktop/mobile launcher fixture (500 then retry same id → 1 count, reopen no count, reload → new count); Curtis's report view desktop/mobile showing Not active and 45 sessions unchanged.

Release steps (each needs approval):
1. Apply 09 SQL via migration tool to shared backend.
2. Set `WEBSITE_CHAT_OPENS_ENABLED = true`.
3. Publish (whole branch includes unrelated unpublished work — review first). Publishing also updates hiline-dave.js live.
4. Insert Hi Line activation row (comment at end of SQL). Counting starts then.
5. Open Hi Line site, click Talk to Dave once, confirm report shows 1.
