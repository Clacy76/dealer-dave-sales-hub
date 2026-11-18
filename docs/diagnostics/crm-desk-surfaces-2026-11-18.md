# Sales Tower CRM surface continuity

## Changes
- Leads retains Total, New, Working and Sold counts but Tower presents one divided marker tally strip, without floating cards, pastel icon squares or colored top bars.
- Shared Card/CollapsiblePanel hooks are styled only under the authenticated CRM tool surface in Tower; dashboard panels retain their existing appearance. Urgent panel rings, pinned state and destructive accents remain visible.
- Calendar days/appointments, inventory card entries, paperwork rows, lead context insets and consultant workspace tallies use integrated paper/board divisions. Marketing tallies lose pastel boxes only in Tower.
- Explicit header/inset hooks and existing section paper styling replace broad class-substring/all-dialog flattening. Existing portal material styling remains; unrelated dialogs are not flattened by the new rules.
- Print preview and Design Studio canvas/proof are explicitly excluded. No renderer, snapshot, QR destination, payment calculation or authorization code changed.

## Checks actually run
- 115 tests across 19 focused files passed: appearance/preferences, dashboard settings/panels, lead context, calendar, deal math, auction and all print tests.
- Signed-in browser at 1280px desktop and 390px mobile in both Modern and Sales Tower: 52 route/detail checks, no page errors. Routes: `/d/{id}/leads`, lead detail, deals, stips, calendar, inventory, print, trade-ins, inspect, inspect?mode=auction; `/c/{id}/workspace`, calendar, inventory.
- Additional populated checks exercised lead detail, browser-mocked deal worksheet/payment matrix, manager and consultant booking drawers (open/close), auction and verified sticker preview in both modes. No page errors; mutation requests were intercepted and blocked, appearance persistence browser-mocked.
- Letter preview retained width/height ratio ~0.772727 in both modes. Print tests include QR decode and output geometry; no physical print job or new live print job created.
- Automatic preview build reported OK. No manual production build/typecheck was run.

## Limits and deployment
- Tested using an existing signed-in Super Admin session through manager and salesperson route layouts, not a separate consultant-only identity. Owner ASSIGNED; no roles, grants, memberships or invitations changed.
- Existing deal-list horizontal overflow at 390px occurs in both modes; remains outside this presentation pass. Physical Android/PWA and exhaustive populated overlays/contrast are unverified.
- Trade-In Intake and Stipulations routes were checked, but new upload/submission/provider actions were not executed. No live customer/dealership writes or external notifications.
- No publication. Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app . Published frontend unchanged: https://newlook.dealeriq.co . Unrelated pending release changes were not published.