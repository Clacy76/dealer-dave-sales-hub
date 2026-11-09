# Two-tone toolbar edges — staging

## Actual Storm Buddy reference
Read-only checkout: Stormbuddy CRM Compass, project `57bab958-80ba-4682-a74a-cdec72e772d6`.
- `src/styles.css:304–315`: glossy navy toolbar, 1px light upper/deep lower inset edges.
- `src/styles.css:327–341`: continuous 4px lower accent ribbon, mixing accent/deep/glow at 0/45/100%.
- `src/styles.css:346–360`: palette-specific chrome and complementary accent shades; forest green/gold, royal blue/yellow.
- `src/routes/_authenticated/dashboard.tsx:83–120`: sidebar brand and upper/footer accent ribbon continuity.
- Existing reference screenshot inspected; it shows a different dashboard presentation, not proof of these colored toolbar styles. Source was authoritative for the signature edge pairing.

## DealerIQ adaptation requested by owner
- 3px light/accent upper pinstripe, 2px complementary accent/deep/glow lower line; toolbar gloss retained.
- Repeated only around sidebar brand chrome, not card edges.
- Both hues derive from selected palette accent channels, with separate light/deep shades.
- Internal positioned edges preserve 64px toolbar geometry and avoid mobile clipping of Storm Buddy's outside band.
- Existing readable toolbar text, photo layers, stationary canvas and navigation unchanged.

Changed: `src/styles.css`, `src/components/WorkspaceShell.tsx` (sidebar brand class).

## Verified
- Signed-in QA dashboard green/blue Day/Night desktop screenshots and toolbar element captures visually inspected.
- Green mobile sidebar screenshot inspected at 390×844 with reduced motion; no horizontal overflow or captured runtime errors.
- Actual Colors control switched Forest Green & Gold then DealerIQ Navy & Electric Blue; both stripes updated.
- All seven palette computed styles confirmed 3px top/2px bottom and distinct top/base/deep values.
- Ten existing appearance/panel preference tests pass; preview build OK.
- Screenshots retained in `screenshots/`.

No publication, schema/data/security changes or edits to Storm Buddy/legacy/Academy.