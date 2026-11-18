# CRM theme continuity — November 18, 2026

## Root cause and scope
SalesTower set `html[data-dash-style=tower]` only while the dashboard component was mounted and removed it on unmount. The saved `ui_prefs.dashboardTheme` was already correct; navigation lost its visual application. Existing Tower CSS covered dashboard markup and shell chrome, not generic tools or body-mounted portals.

WorkspaceShell now owns the attribute lifecycle for both authenticated `/d` and `/c` CRM shells. One shared explicit toggle appears on every workspace screen. Nested tools use whiteboard-paper surfaces and existing chrome/walnut/leather assets; document-scoped semantic tokens reach dialogs, menus and drawers. The assistant has a chrome edge and leather header. Modern retains the existing palette/day/night styling. Leaving the CRM removes its skin. No route destinations, permissions, pricing, print raster geometry or business logic changed.

Add Customer deliberately preserves the existing destination: Leads list, then its Add lead button opens the creation dialog. It does not automatically open the form.

## Changed files
- `src/components/WorkspaceShell.tsx`
- `src/components/tower/SalesTower.tsx`
- `src/components/tower/DashboardThemeToggle.tsx` (new)
- `src/components/assistant/AssistantDock.tsx`
- `src/routes/_authenticated/d.$dealershipId.index.tsx`
- `src/routes/_authenticated/c.$dealershipId.index.tsx`
- `src/lib/crm-appearance.ts` (new)
- `src/lib/crm-appearance.test.tsx` (new)
- `src/styles.css`
- `src/components/AGENTS.md`, `roadmap.md`, this report.

## Checks actually run
- Final Vitest: **22 tests / six files passed**, exit 0: CRM appearance lifecycle, UI preferences, serialized saved dashboard preferences, tower tally/view-as, language messages.
- Latest automatic preview compilation after final styling edit: **build OK at 20:00:56 UTC**. No manual production build run (project harness owns builds).
- Playwright signed-in desktop 1280×1800 and mobile 390×844: explicit Modern/Tower switch, Add Customer → Leads, Add lead open/close, empty required first-name validation, invalid-email validation, Print QR → Print Portal, View Inventory → inventory, sidebar inventory/calendar/leads, loaded existing `[TEST] QR check` customer detail and Back to leads, assistant open/close, browser back, refresh in both modes, mobile menu → Print Portal, mobile assistant and forms. No horizontal overflow in checked mobile forms; zero page errors.
- `/c` salesperson shell → Add Customer → shared `/d` Leads retained Tower.
- Screenshots of settled desktop/mobile assistant, form and loaded customer detail inspected.
- Browser-only profile preference PATCH/GET emulation verified persistence without altering the real profile. All other writes blocked; alerts sweep intentionally blocked. `has_dealership_role` also blocked on the consultant presentation pass, so that pass verifies rendering with the signed-in owner, not a real consultant's authorization.
- Read-only live dealer/customer/inventory requests only; no customer creation, appointments, invitations, messages, printer output, schema changes or publication.

## Gaps and release state
Physical installed Android/PWA, software keyboard/open-form rotation, every sidebar destination and every modal state, exhaustive color/contrast certification, real profile persistence write and real consultant-only session were not tested. Existing persistence tests and browser-only storage emulation passed. No claim of successful customer writes or PDF generation in this theme-only task.

Owner access remains ASSIGNED as previously established; no grants or ownership changes. Preview-only frontend change; database unchanged; no unresolved errors in latest preview build. Unrelated release items remain pending in roadmap; no publication.

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9