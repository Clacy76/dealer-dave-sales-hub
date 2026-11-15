# Shared background regression audit — November 15, 2026

## Exact cause and restoration
History comparison: pre-contrast `3ad0281` / Nov15 baseline `3615a71`; introducing change `2dcd0ac` (milestone `6af47e7`); page/panel restoration `fe6af86` (milestone `bcc7025`).

The contrast edit appended opaque canvas-paper/dashboard-glass, heavier photo veils, opaque toolbar/sidebar treatments, a solid dashboard main and photo-review surface. Those page/panel overrides had already been removed before this request. Remaining global regressions were the unlayered field background rule, forced disabled background/image removal, and shared Input `bg-background`.

## Files changed this request
- `src/styles.css`: removed forced field backgrounds and disabled background/background-image overrides; retained opacity 1, readable borders/focus. Extended existing typography-only overlay ink/halo styling to workspace descriptions, labels and fields: 16px/500, requested Day/Night ink, 1.5 line-height. Review descriptions remain 18px; no page/panel backgrounds added.
- `src/components/ui/input.tsx`: restored original `bg-transparent`; retained text/focus accessibility, 16px/500 at all widths.
- `roadmap.md` and this audit report: status/evidence only.

## Historical boundary
The original WorkspaceShell enables the showroom only on bare `/d/{id}` and `/c/{id}` dashboard homes. This condition was unchanged by the contrast edits. Nested tabs originally had neutral page canvases; adding showroom everywhere would be a new design, not restoration, so it was not done. Existing solid cards, modal bodies, menus and printable paper are pre-contrast and unchanged. All audited workspace main elements remain transparent; only dashboard has the historic decorative showroom.

## Route matrix
Authenticated existing owner grant used (ASSIGNED, unchanged). Viewport 1280×1800. Day and Night captured. Baseline is immediately before this request, not a rendered historical checkout. Historical comparison used source diffs. Screenshot filenames reference temporary `/tmp/browser/surface-regression/` evidence.

| Route | Theme | Result | Before capture | After capture |
|---|---|---|---|---|
| /d/{HiLine}/ | light | Historic showroom loaded | before-dealer-light.png | after-dealer-light.png |
| /d/{HiLine}/ | dark | Historic showroom loaded | before-dealer-dark.png | after-dealer-dark.png |
| /d/{HiLine}/leads | light | Original non-photo canvas; no main backplate | before-dealer-leads-light.png | after-dealer-leads-light.png |
| /d/{HiLine}/leads | dark | Original non-photo canvas; no main backplate | before-dealer-leads-dark.png | after-dealer-leads-dark.png |
| /d/{HiLine}/conversations | light | Original non-photo canvas; no main backplate | before-dealer-conversations-light.png | after-dealer-conversations-light.png |
| /d/{HiLine}/conversations | dark | Original non-photo canvas; no main backplate | before-dealer-conversations-dark.png | after-dealer-conversations-dark.png |
| /d/{HiLine}/calendar | light | Original non-photo canvas; no main backplate | before-dealer-calendar-light.png | after-dealer-calendar-light.png |
| /d/{HiLine}/calendar | dark | Original non-photo canvas; no main backplate | before-dealer-calendar-dark.png | after-dealer-calendar-dark.png |
| /d/{HiLine}/deals | light | Original non-photo canvas; no main backplate | before-dealer-deals-light.png | after-dealer-deals-light.png |
| /d/{HiLine}/deals | dark | Original non-photo canvas; no main backplate | before-dealer-deals-dark.png | after-dealer-deals-dark.png |
| /d/{HiLine}/inventory | light | Original non-photo canvas; no main backplate | before-dealer-inventory-light.png | after-dealer-inventory-light.png |
| /d/{HiLine}/inventory | dark | Original non-photo canvas; no main backplate | before-dealer-inventory-dark.png | after-dealer-inventory-dark.png |
| /d/{HiLine}/inventory-manager | light | Original non-photo canvas; no main backplate | before-dealer-inventory-manager-light.png | after-dealer-inventory-manager-light.png |
| /d/{HiLine}/inventory-manager | dark | Original non-photo canvas; no main backplate | before-dealer-inventory-manager-dark.png | after-dealer-inventory-manager-dark.png |
| /d/{HiLine}/print | light | Original non-photo canvas; no main backplate | before-dealer-print-light.png | after-dealer-print-light.png |
| /d/{HiLine}/print | dark | Original non-photo canvas; no main backplate | before-dealer-print-dark.png | after-dealer-print-dark.png |
| /d/{HiLine}/inspect | light | Original non-photo canvas; no main backplate | before-dealer-inspect-light.png | after-dealer-inspect-light.png |
| /d/{HiLine}/inspect | dark | Original non-photo canvas; no main backplate | before-dealer-inspect-dark.png | after-dealer-inspect-dark.png |
| /d/{HiLine}/trade-ins | light | Original non-photo canvas; no main backplate | before-dealer-trade-ins-light.png | after-dealer-trade-ins-light.png |
| /d/{HiLine}/trade-ins | dark | Original non-photo canvas; no main backplate | before-dealer-trade-ins-dark.png | after-dealer-trade-ins-dark.png |
| /d/{HiLine}/inspect?mode=auction | light | Original non-photo canvas; no main backplate | Not captured at baseline | after-dealer-inspect?mode=auction-light.png |
| /d/{HiLine}/inspect?mode=auction | dark | Original non-photo canvas; no main backplate | Not captured at baseline | after-dealer-inspect?mode=auction-dark.png |
| /d/{HiLine}/lenders | light | Original non-photo canvas; no main backplate | before-dealer-lenders-light.png | after-dealer-lenders-light.png |
| /d/{HiLine}/lenders | dark | Original non-photo canvas; no main backplate | before-dealer-lenders-dark.png | after-dealer-lenders-dark.png |
| /d/{HiLine}/stips | light | Original non-photo canvas; no main backplate | before-dealer-stips-light.png | after-dealer-stips-light.png |
| /d/{HiLine}/stips | dark | Original non-photo canvas; no main backplate | before-dealer-stips-dark.png | after-dealer-stips-dark.png |
| /d/{HiLine}/onboarding | light | Original non-photo canvas; no main backplate | before-dealer-onboarding-light.png | after-dealer-onboarding-light.png |
| /d/{HiLine}/onboarding | dark | Original non-photo canvas; no main backplate | before-dealer-onboarding-dark.png | after-dealer-onboarding-dark.png |
| /d/{HiLine}/settings | light | Original non-photo canvas; no main backplate | before-dealer-settings-light.png | after-dealer-settings-light.png |
| /d/{HiLine}/settings | dark | Original non-photo canvas; no main backplate | before-dealer-settings-dark.png | after-dealer-settings-dark.png |
| /d/{HiLine}/integrations | light | Original non-photo canvas; no main backplate | before-dealer-integrations-light.png | after-dealer-integrations-light.png |
| /d/{HiLine}/integrations | dark | Original non-photo canvas; no main backplate | before-dealer-integrations-dark.png | after-dealer-integrations-dark.png |
| /d/{HiLine}/admin | light | Original non-photo canvas; no main backplate | before-dealer-admin-light.png | after-dealer-admin-light.png |
| /d/{HiLine}/admin | dark | Original non-photo canvas; no main backplate | before-dealer-admin-dark.png | after-dealer-admin-dark.png |
| /d/{HiLine}/ai-team | light | Original non-photo canvas; no main backplate | before-dealer-ai-team-light.png | after-dealer-ai-team-light.png |
| /d/{HiLine}/ai-team | dark | Original non-photo canvas; no main backplate | before-dealer-ai-team-dark.png | after-dealer-ai-team-dark.png |
| /d/{HiLine}/team | light | Original non-photo canvas; no main backplate | before-dealer-team-light.png | after-dealer-team-light.png |
| /d/{HiLine}/team | dark | Original non-photo canvas; no main backplate | before-dealer-team-dark.png | after-dealer-team-dark.png |
| /d/{HiLine}/activity | light | Original non-photo canvas; no main backplate | before-dealer-activity-light.png | after-dealer-activity-light.png |
| /d/{HiLine}/activity | dark | Original non-photo canvas; no main backplate | before-dealer-activity-dark.png | after-dealer-activity-dark.png |
| /d/{HiLine}/alerts | light | Original non-photo canvas; no main backplate | before-dealer-alerts-light.png | after-dealer-alerts-light.png |
| /d/{HiLine}/alerts | dark | Original non-photo canvas; no main backplate | before-dealer-alerts-dark.png | after-dealer-alerts-dark.png |
| /d/{HiLine}/offers | light | Original non-photo canvas; no main backplate | before-dealer-offers-light.png | after-dealer-offers-light.png |
| /d/{HiLine}/offers | dark | Original non-photo canvas; no main backplate | before-dealer-offers-dark.png | after-dealer-offers-dark.png |
| /d/{HiLine}/follow-up | light | Original non-photo canvas; no main backplate | before-dealer-follow-up-light.png | after-dealer-follow-up-light.png |
| /d/{HiLine}/follow-up | dark | Original non-photo canvas; no main backplate | before-dealer-follow-up-dark.png | after-dealer-follow-up-dark.png |
| /d/{HiLine}/marketing | light | Original non-photo canvas; no main backplate | before-dealer-marketing-light.png | after-dealer-marketing-light.png |
| /d/{HiLine}/marketing | dark | Original non-photo canvas; no main backplate | before-dealer-marketing-dark.png | after-dealer-marketing-dark.png |
| /d/{HiLine}/dave | light | Original non-photo canvas; no main backplate | before-dealer-dave-light.png | after-dealer-dave-light.png |
| /d/{HiLine}/dave | dark | Original non-photo canvas; no main backplate | before-dealer-dave-dark.png | after-dealer-dave-dark.png |
| /d/{HiLine}/test-dave | light | Original non-photo canvas; no main backplate | before-dealer-test-dave-light.png | after-dealer-test-dave-light.png |
| /d/{HiLine}/test-dave | dark | Original non-photo canvas; no main backplate | before-dealer-test-dave-dark.png | after-dealer-test-dave-dark.png |
| /d/{HiLine}/signage | light | Original non-photo canvas; no main backplate | before-dealer-signage-light.png | after-dealer-signage-light.png |
| /d/{HiLine}/signage | dark | Original non-photo canvas; no main backplate | before-dealer-signage-dark.png | after-dealer-signage-dark.png |
| /d/{HiLine}/inventory/import | light | Original non-photo canvas; no main backplate | before-dealer-inventory-import-light.png | after-dealer-inventory-import-light.png |
| /d/{HiLine}/inventory/import | dark | Original non-photo canvas; no main backplate | before-dealer-inventory-import-dark.png | after-dealer-inventory-import-dark.png |
| /d/{HiLine}/inventory/imports | light | Original non-photo canvas; no main backplate | before-dealer-inventory-imports-light.png | after-dealer-inventory-imports-light.png |
| /d/{HiLine}/inventory/imports | dark | Original non-photo canvas; no main backplate | before-dealer-inventory-imports-dark.png | after-dealer-inventory-imports-dark.png |
| /d/{HiLine}/inventory/new | light | Original non-photo canvas; no main backplate | before-dealer-inventory-new-light.png | after-dealer-inventory-new-light.png |
| /d/{HiLine}/inventory/new | dark | Original non-photo canvas; no main backplate | before-dealer-inventory-new-dark.png | after-dealer-inventory-new-dark.png |
| /d/{HiLine}/inventory/scrape | light | Original non-photo canvas; no main backplate | before-dealer-inventory-scrape-light.png | after-dealer-inventory-scrape-light.png |
| /d/{HiLine}/inventory/scrape | dark | Original non-photo canvas; no main backplate | before-dealer-inventory-scrape-dark.png | after-dealer-inventory-scrape-dark.png |
| /admin | light | Original non-photo canvas; no main backplate | before-admin-light.png | after-admin-light.png |
| /admin | dark | Original non-photo canvas; no main backplate | before-admin-dark.png | after-admin-dark.png |
| /super-admin/admins | — | Locator.wait_for: Timeout 7000ms exceeded. Call log:   - waiting for locator("main").first to be visible  | Not captured at baseline | — |
| /super-admin/renquest | light | Original non-photo canvas; no main backplate | Not captured at baseline | after-super-admin-renquest-light.png |
| /super-admin/renquest | dark | Original non-photo canvas; no main backplate | Not captured at baseline | after-super-admin-renquest-dark.png |
| /manuals | light | Separate original layout | Not captured at baseline | after-manuals-light.png |
| /manuals | dark | Separate original layout | Not captured at baseline | after-manuals-dark.png |
| /d/{HiLine}/leads/3065eaa7-c78d-4538-87e0-a5dabdf9e895 | light | Original non-photo canvas; no main backplate | Not captured at baseline | after-dealer-leads-3065eaa7-c78d-4538-87e0-a5dabdf9e895-light.png |
| /d/{HiLine}/leads/3065eaa7-c78d-4538-87e0-a5dabdf9e895 | dark | Original non-photo canvas; no main backplate | Not captured at baseline | after-dealer-leads-3065eaa7-c78d-4538-87e0-a5dabdf9e895-dark.png |
| /d/{HiLine}/inventory/314cd79f-0764-44d0-a757-a28333f63433 | light | Original non-photo canvas; no main backplate | Not captured at baseline | after-dealer-inventory-314cd79f-0764-44d0-a757-a28333f63433-light.png |
| /d/{HiLine}/inventory/314cd79f-0764-44d0-a757-a28333f63433 | dark | Original non-photo canvas; no main backplate | Not captured at baseline | after-dealer-inventory-314cd79f-0764-44d0-a757-a28333f63433-dark.png |

## Additional checks
- 72 successful route/theme captures; one administrator-access route could not leave “Verifying administrator access…”. Zero uncaught page errors in route audit.
- Settled authenticated inventory and lead detail pages captured using real links. No saved deal available: deal detail not exercised; no deal created.
- Unsaved appointment sheet, Add lead, Add lender, inspection start and trade walkaround start checked in both themes; no save/submit/provider action performed.
- Academy toolbar/sidebar links verified as https://academy.dealeriq.co/ with new-tab target; Academy external pages/progress not tested or modified.
- 390×844 Day/Night dashboard/photo-review checks rerun: no horizontal overflow, original photo loaded, transparent canvas.
- Existing appearance tests: 15 passed across ui-prefs, panel-prefs and dashboard-layout. Preview build OK at 17:44:38 UTC. No manual build/typecheck run.

## Exceptions / not complete
- `/super-admin/admins` stayed at access verification; rendered admin-management controls not verified. Authorization was not changed to bypass this.
- No saved deal available for nested deal detail; no populated trade-in packet/modal, completed inspection report, all print sub-tabs or every possible nested/modal state verified.
- Some initial baseline captures were still loading; after captures waited three seconds and real record details were separately checked.
- No full platform WCAG/composite certification; token/local-halo contrast is not proof of every glyph.
- No universal showroom background was restored because history does not contain one for nested tabs. If owner expects a different approved version, its exact history point is needed; do not invent that version.

## Release state
Working shared control restoration in preview; exhaustive all-state verification remains incomplete. No publication/deployment, data writes, inventory/feed/Cloudways changes, grants or provider charges. Primary site https://newlook.dealeriq.co remains untouched; checked local preview http://localhost:8080.
