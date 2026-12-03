# Project monitoring review — December 3, 2026

## Outcome
- Universal QR/HiLine chat-block finding: **stale**, not fixed by disabling protections. Current vehicle and HiLine website readiness are enabled; regular showroom readiness remains separately gated. Published text/voice is not certified by this review.
- Inventory printing: **fixed**. Consultants retain local Quick print sticker; authorized managers retain the portal. Quick print does not create a batch confirmation or clear Needs stickers.
- Team cards: **fixed**. New managed cards waiting for their first verified approved link activate on that link. Older/manual-off cards stay off. Creation feedback reads final saved state.
- Admin-owned leads: **fixed**. Eligible verified admins remain valid assignment targets without duplicate grants; directory, prospect/appointment guards and form preservation are aligned. Intentional assignment changes are confirmed in the UI and recorded in the timeline.

## Verification
- **87 tests passed** across nine focused files; automatic build OK, no unresolved build errors.
- Original two Sales failures reproduced in disposable local PostgreSQL before applying the repair there.
- Exact applied migration re-tested locally: immediate/delayed verified links, consented public-card lead into the correct rep's RLS-visible list, wrong-email/rejected/unverified/manual-off/legacy-off denial, idempotence, immutable identity, manager/admin assignment parity, appointment edits, audit, rep denial and admin MFA denial.
- Actual Sales editors rendered in browser against a local-only request adapter executing SQL as isolated fixture identities: stage-only save preserved absent-directory admin, cancelled unassignment retained owner, blank rep card creation linked verified email and read back Card is live. Screenshots inspected; no page runtime errors. Fixture-only development websocket warnings are not production evidence.
- Actual signed-in owner Richardson inventory/dialog checked. Authenticated consultant-capability fixture checked grid/list → quick-print window with loaded QR, no portal link, direct portal denial. Physical printing and a separate actual consultant account were not tested.
- Live readback: readiness column installed; zero waiting legacy cards; eight existing admin-owned prospects retained. No live customer/lead/card/role test rows or unsolicited messages were created.
- Live Sales sign-in attempt redirected to `/auth?next=%2Fsales`; no live write flow claimed. Authenticated database behavior and browser editors were verified with isolated identities, not a production MFA bypass.

## Owner, deployment and recovery
- Owner **ASSIGNED and preserved** from existing verified grants; no owner/admin grants or MFA changes. Later renewed preview sign-in did not open Sales; recovery or reauthentication remains separate from this change.
- Migration 0106 is applied to the shared Lovable Cloud backend after approved isolated validation. UI changes remain **unpublished**.
- No price/checkout/domain changes, paid AI calls, external calendar events or publication.
- Recovery definitions saved in `docs/remediation/12-sales-monitoring-rollback.sql`; they are a reviewed restoration proposal, not an executed or fully restored backup. Database backups were not inspected. Existing rows require no backfill and were not bulk activated/reassigned.

## Exact links
- [Richardson inventory preview](https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/c/9a8a1f4c-9214-4462-a0f4-74ce194f03f6/inventory)
- [Sales cards preview](https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/sales/cards)
- [Sales leads preview](https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/sales)
- [Existing live site — not published this turn](https://newlook.dealeriq.co)