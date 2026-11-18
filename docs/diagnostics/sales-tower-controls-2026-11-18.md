# Sales Tower desk controls — November 18, 2026

## Result and cause
Leads used the ordinary primary Button and raw rounded status buttons. The dashboard's chrome finish was restricted to `.sales-tower .tower-chrome-btn`, while the theme switch selected state used a navy gradient.

The dashboard and themed CRM now share the existing `assets/tower/chrome.jpg` brushed-metal finish, beveled edges, inset pressed shadows and underlined selections. Primary commands in CRM content and dialog/alert-dialog portals inherit it; destructive, link and ordinary icon-tool variants are not broadly restyled. Modern styling remains unchanged.

## Changed code
- `src/styles.css`: shared theme-only desk-control selectors and semantic material/shadow tokens; selected/pressed/focus treatments; wrapping labels and minimum 44px height.
- `src/routes/_authenticated/d.$dealershipId.leads.index.tsx`: status controls use existing Button component, retain status handlers and aria-pressed, with opt-in shared desk-control class.
- `roadmap.md`: bounded verification status.

## Actual verification
- `bunx vitest run src/lib/crm-appearance.test.tsx src/lib/ui-prefs.test.ts src/lib/dashboard-settings.test.ts src/lib/tower/tally.test.ts src/lib/tower/view-as.test.ts`: 18 tests in five files passed, exit 0.
- Automatic preview build: build OK, 2026-11-18T20:10:25Z. No manual build/typecheck was run.
- Signed-in HiLine preview at `/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/leads`: dashboard Add Customer and Leads Add lead have identical computed chrome image; all eight existing status controls change aria-pressed correctly with exactly one selection; keyboard Tab and Space work with a 3px visible focus outline; Add lead opens and native required-field validation remains functional; close action works.
- Desktop 1280×1800 and mobile 320/360/390×844 screenshots inspected, plus 24px enlarged filter labels at 390px. Controls remain inset, wrap and meet 44px height. Selected theme control remains metal with an inset border/shadow and underline. Modern restores blue primary and rounded filters.
- Zero browser page errors. Profile preference saves were intercepted into a browser-only fixture; other mutations blocked. No customer record, membership, invitation, or permission changes.

## Gaps and release state
At 320px the existing top toolbar extends approximately 9px beyond the viewport; the Leads controls themselves fit. This unrelated toolbar layout was left unchanged. Physical Android/PWA, exhaustive CRM buttons, real preference persistence and physical devices were not checked. Owner ASSIGNED unchanged; no authorization changes. Nothing published.

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app