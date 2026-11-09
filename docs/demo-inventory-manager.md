# Demo Inventory Manager — functional vs blocked

## Isolation verified
Backend remains shared: Lacy Motors **0 vehicles**, QA Synthetic Motors **9 vehicles**, unchanged after demo. No schema migration or shared seed/data writes performed. The owner route uses existing authenticated active dealership memberships; manager/consultant/staff roles are denied by the owner guard. Browser storage is sessionStorage keyed by user + dealership, separate from real inventory and customers. Live alert sweep and AI assistant are not mounted on the demo page.

## Exact owner steps
1. Open your dealership **Inventory** page.
2. Click **Demo Inventory Manager**.
3. Click **Load Demo Inventory**: loads 12 local fixtures, DEMO stocks and deliberately invalid DEMO-NOT-A-VIN identifiers.
4. Choose **Simulate QR scan** on a fixture. Scan alone creates no lead. Ask about price, stock or features in **QR & Dave**.
5. Check simulated consent, then **Create demo lead**, **Request demo handoff**, **Claim demo handoff**, **Simulate appointment**.
6. Open **Demo dashboard** to read local counts, selected vehicle and simulated activity.
7. **Reset Demo** confirms and removes only this tab/session’s demo state. Reload keeps session state; no shared records are touched.

## Working
- Twelve plausible sample vehicles, inventory selection, sample prices/features, local deterministic Dave answers and consent-gated journey simulation.
- Generated/downloadable test QR, margin four modules, decoded by test to `https://demo.invalid/dealeriq/vehicle/demo-1?mode=DEMO`. Reserved invalid hostname cannot be mistaken for a functioning production resolver. External scan does not open Dave; use Simulate scan.
- Owner load/reset, per-user/dealer browser state, isolated mini-dashboard and appointment requests explicitly not confirmed bookings.
- Honda remains **Photo unavailable**: no permitted exact Accord photo exists. Separate fictional **DealerIQ Concept Coupe** uses the existing owned generated coupe image, never mapped to Honda. Other named models honestly show placeholders.

## Blocked / not claimed
- No real inventory feed import, database seed, public QR chat/capture, customer accounts, email/SMS, finance, e-sign or real appointment integration.
- Shared-backend activation requires approved isolated staging. Demo does not test production RLS/dispatch/QR resolver behavior, nor make the public-launch security gate pass.
- Exact owned/licensed images for named vehicle fixtures are still needed; no guessed stock photos. Academy and legacy remain untouched; based on its sample-import concept, not a claimed live Academy integration.
- Lower-role browser account unavailable: owner-only policy tested in unit tests; authenticated browser verified as actual owner only.

## Verification and files
**282 tests / 45 files passed**; nine new demo tests cover invalid identifiers, owner roles, storage scope, consent, scan/no-lead, handoff/appointment prerequisites, exact sample answers and QR decoding. Owner browser ran load → Q&A → consent → lead → handoff request/claim → appointment → dashboard → reload → reset; **zero mutation requests while exercising demo**. Desktop/mobile screenshots inspected, no mobile overflow. Compilation OK.

Files: `src/lib/demo/inventory.ts`, `inventory.test.ts`, `qr.test.ts`, `AGENTS.md`; `src/components/demo/DemoInventoryManager.tsx`; `src/routes/_authenticated/d.$dealershipId.demo.tsx`; inventory entry link, dealer layout demo assistant exclusion, WorkspaceShell demo alert exclusion. Security remediation unchanged. Nothing published.