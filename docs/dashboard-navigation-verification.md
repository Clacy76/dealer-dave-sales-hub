# Direct Dashboard and Day-theme verification

## Implemented
- Login's single post-auth decision preserves a safe deep link, otherwise resolves the user's active memberships directly to `/c/{dealershipId}` (consultant only) or `/d/{dealershipId}` (staff). The last authorized dealership is remembered per user; absent/stale preference uses a stable membership ordering. Platform-only accounts go to `/admin`; accounts with no dealership retain onboarding.
- `/dashboard` and default `/app` resolve without displaying the workspace picker. Explicit `/app?switch=true` retains workspace selection. Logo and toolbar dealership shortcut point directly to the current workspace dashboard. Shared consultant CRM pages use the consultant dashboard destination; no blanket redirects change feature deep links.
- One Dashboard label, active `aria-current`, grouped secondary links, white Day sidebar/header, warm near-white canvas, charcoal text, quiet blue/palette accents and subtle borders. Night mode remains separate. Shared page headings no longer layer photography/gradients under text.
- Staff dashboard now has three inline counts, a waiting-customer action, real customer-linked vehicle facts/photo or labeled illustration, one compact activity stream and collapsed follow-up/setup/history. Consultant dashboard retains its compact editorial layout.
- Device theme application waits for local preference hydration, avoiding an initial empty-preference overwrite of the early theme bootstrap.

## Routes and changed source files
Routes: `/auth`, `/app`, `/dashboard`, `/c/$dealershipId`, `/d/$dealershipId`; shared lead/conversation/deal pages inherit corrected navigation and headings.

- `src/lib/dashboard-navigation.ts`, `dashboard-navigation.test.ts`, `use-dashboard-path.ts`
- `src/routes/auth.tsx`
- `src/routes/_authenticated/app.tsx`, `dashboard.tsx`
- `src/routes/_authenticated/c.$dealershipId.tsx`, `d.$dealershipId.tsx`, `d.$dealershipId.index.tsx`
- `src/components/WorkspaceShell.tsx`
- `src/lib/i18n/index.tsx`, `src/styles.css`
- `AGENTS.md`, `roadmap.md`

## Verified
- Authenticated owner account with active owner memberships, exercising both actual consultant and dealer dashboard pages. No mocked browser records or changed roles.
- Sidebar Dashboard from Leads, logo from Leads, refresh, direct `/auth`, `/dashboard`, `/app`: correct dealer dashboard, no picker or loop. Valid auth lead deep link preserved; explicit Switch workspace retains the picker.
- Day/Night desktop 1280×1800 and mobile 390×844 captures, no horizontal overflow. All seven palette choices and dealer default clicked; Day persisted on reload; keyboard reached a link; no page errors.
- 28 targeted tests pass: consultant/manager/owner/default selection, stale preference rejection, safe deep links, appearance preferences, calm priority, activity dedupe and lead-detail logic. Latest harness build OK.
- Actual read-only Storm Buddy dashboard source, palette menu and CSS inspected; saved reference image compared. Automotive photo/context and real scoped counts replace roofing/map/demo data. Compact inline counts intentionally differ from reference tiles per owner's correction.

Screenshots: `docs/dashboard-navigation-screenshots/` includes pre-change home/dealer/mobile and after consultant/dealer Day/Night desktop/mobile. Pre-change capture used the account's saved appearance; no separate pre-change Night capture was taken.

## Remaining verification gaps
- Active membership audit contains only the owner account. Separate real salesperson and sales-manager sessions, and password-entry login (no credentials requested/reset), cannot be verified. Their route-selection rules are covered by tests, not equivalent to real role browser QA.
- Contrast was visually reviewed for displayed Day/Night controls; no exhaustive automated contrast audit or native-language review. Existing partial translations retain English fallback; sidebar group labels/new manager copy are English.
- Browser navigation Back behavior and system-mode switching were not separately exercised. Feature routes and security guards were preserved.
- Existing test vehicle photo fixture can render as a dark image; no real photo was substituted or fabricated. Missing photos use explicitly labeled showroom illustrations, not customer inventory claims.

Nothing published, no legacy changes, no production migration, no new customer data or role changes.