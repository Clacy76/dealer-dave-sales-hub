# Branded shell correction — 9 November 2026

## Preview changes
- Full-width solid, deep palette-colored toolbar above both sidebar and content, including Day mode. Language, colors, mode and bell remain upper-right.
- Automotive image-backed sidebar with a translucent palette-colored wash, light navigation text, vivid selected link and visible keyboard focus.
- Light neutral content canvas; compact blue/teal/violet KPI strip, tinted spotlight/activity headers and secondary rows. Real customer/vehicle linkage is unchanged; showroom fallback is explicitly labeled.
- Six follow-up numbers are now one compact inline strip, not six boxed cards. Removed the nested follow-up accordion inside the dashboard's existing collapsed overview. No send/consent/status logic changed.

## Exact implementation files and tokens
- `src/components/WorkspaceShell.tsx`: shared header moved above the entire workspace; sticky sidebar, same branded mobile drawer, shared dashboard shortcuts and preference controls.
- `src/styles.css`: removed white Day navigation overrides; added `--shell-header`, `--shell-on-color`, `--shell-hover`, `--shell-sidebar`, `--shell-active`, `--shell-edge`, `--shell-shadow`, `--section-tint`; scoped sidebar token aliases to `.workspace-frame`. Shell colors derive from existing `--brand-h` and `--brand-c`; Night deepens the material without removing branding. Tints mix in OKLab to avoid unintended pink hue shifts when mixing with white.
- `src/routes/_authenticated/c.$dealershipId.index.tsx`: tinted compact quick-action surface and colored tool icons.
- `src/components/followup/FollowUpCommandCenter.tsx`: inline KPI presentation and unnested compact summary; explicit missing-data guard.
- `AGENTS.md`, `roadmap.md`: architecture rule and task tracking. Saved owner design correction as a preference.

## Routes
Shared shell applies to all existing consultant `/c/$dealershipId/*`, dealer `/d/$dealershipId/*` and admin workspace pages that use `WorkspaceShell`.
Directly checked: `/d/$dealershipId`, `/c/$dealershipId`, `/d/$dealershipId/leads`, `/d/$dealershipId/settings`; Dashboard and logo/home shortcuts remain direct. No route, permission or database changes.

## Reference comparison
Read-only inspection of Storm Buddy project `57bab958-80ba-4682-a74a-cdec72e772d6`: actual workspace layout, sidebar, dashboard, theme CSS and saved `New_Dash.png` reference. That saved image predates the owner's burgundy recordings and has pale navigation; it is not represented as those recordings. The owner's explicit rich-navigation direction supersedes that saved image. DealerIQ Racing palette demonstrates burgundy/red header, tinted image-backed sidebar and red selection; DealerIQ default remains automotive blue.

`docs/branded-shell-screenshots/reference-comparison.png` places the saved reference and live DealerIQ Day/Racing view on equal 1280×1800 comparison canvases; the shorter reference is padded, not stretched. Automotive spotlight replaces storm radar; no fake map, appointments or extra duplicate activity feed was added. Existing opportunity map stays collapsed with full-map access.

## Verification
- Signed-in owner account; authorized existing records, no mocked query responses or new sample rows. Owner exercised both consultant and dealer routes, not independent salesperson/manager sessions.
- Seven palette choices clicked in Day and Night (14 combinations); both header and sidebar changed. Racing persisted after reload; restored DealerIQ/Day through the actual controls.
- Navigation text contrast measured from rendered CSS colors, converted to sRGB: header minimum 10.71:1, base sidebar minimum 14.30:1, selected navigation minimum 5.76:1. All exceed 4.5:1. Image-backed sidebar has the additional tinted wash; this is not an exhaustive contrast audit of every application element.
- Desktop 1280×1800 and mobile 390×844: no horizontal overflow, branded drawer opens/closes via visible controls, preference menus work, reduced-motion capture, no page errors. Light/dark screenshots visually reviewed.
- Sidebar Leads → logo/home → dashboard and Settings verified; follow-up overview opens once and shows accurate existing counts/provider notice.
- 25 dashboard/navigation/preferences/panel/activity tests plus 15 follow-up-engine tests passed; latest automatic build OK.

## Screenshots
Folder: `docs/branded-shell-screenshots/`.
Before: `before-light-desktop.png` (early signed-in loading capture).
After: `dealer-light-desktop.png`, `racing-light-desktop.png`, `consultant-light-desktop.png`, `consultant-dark-desktop.png`, `leads-light-desktop.png`, `settings-light-desktop.png`, `followup-light-desktop.png`, `consultant-light-mobile.png`, `consultant-dark-mobile.png`, `sidebar-light-mobile.png`, `reduced-motion-mobile.png`, `reference-comparison.png`.

## Remaining gaps
- Independent salesperson/sales-manager browser sessions unavailable: only existing owner memberships were available; no roles/users changed.
- Existing consultant TEST photo fixture is a flat dark image. Its correct vehicle association is preserved; no unrelated car substituted. Dealer fallback is explicitly illustrative, not inventory.
- Exact same-viewport comparison with the owner's two recordings cannot be claimed: recordings were described, not supplied as readable video files this turn. Saved reference comparison and actual source audit are supplied instead.
- No full-app translation/native-language review or exhaustive every-route visual audit. Every content route retains its existing head metadata; only pathless authenticated layout lacks a separate content head.

Nothing published; no production, legacy, Storm Buddy, customer data or role changes. Only appearance preference/panel settings were changed through normal user controls during verification.