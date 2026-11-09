# Automotive finish — staging only

Implemented a static restrained automotive-paint finish, without animated reflections or new blur. Header/sidebar/active navigation, primary Button, shared panel header bands/rails and home KPI accents now have token-derived tonal depth and upper-edge highlights. Dashboard photo and paper layers remain unchanged.

## Changed files
- `src/styles.css`: semantic paint tokens, narrow edge sheen, tonal gradients, inset light, shadows, forced-colors fallback and KPI rails.
- `src/components/ui/button.tsx`: default primary variant uses shared paint finish; other variants unchanged.
- `src/components/dashboard/CollapsiblePanel.tsx`: header finish and tone-matched accent rails; behavior unchanged.

## Verification
- Signed-in existing QA dealership dashboard inspected, without customer mutations.
- Green and blue desktop Day/Night screenshots visually inspected; green mobile Day/Night inspected at 390×844 with reduced motion. Desktop 1280×1800.
- All seven supported palette hues produce matching derived navigation gradients.
- Header/active-nav sampled upper-edge light-text contrast: green 9.81/5.76 and blue 10.16/6.03; Night headers 13.71/14.13. Night primary buttons retain their existing dark-text pair.
- Colors menu opens, shared primary control shows finish, follow-up panel expands from collapsed to open. Mobile has no horizontal overflow; no captured page errors.
- `bunx vitest run src/lib/ui-prefs.test.ts src/lib/panel-prefs.test.ts`: 10 tests pass.
- Preview build OK. Existing content-route metadata retained.

Screenshots: `screenshots/forest-light-desktop.png`, `forest-dark-desktop.png`, `dealeriq-light-desktop.png`, `dealeriq-dark-desktop.png`, `forest-light-mobile.png`, `forest-dark-mobile.png`.

No publish, backend changes, real customer writes, legacy/Academy edits or release-gate changes. Existing feed/admin/security blockers remain unchanged.