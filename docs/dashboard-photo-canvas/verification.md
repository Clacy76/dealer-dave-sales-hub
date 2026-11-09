# Stationary dashboard photo canvas — November 9

Visual-only change; security remediation, database, navigation destinations and customer queries preserved. Nothing published.

## Implementation
- `WorkspaceShell.tsx`: exact `/c/{id}` and `/d/{id}` dashboard matching; fixed decorative photo below panels, bounded to central canvas (after 240px sidebar + frame, below toolbar), absent from other tools.
- `src/styles.css`: independent Day/Night photo veil and glass/paper tokens, 3px panel blur, layered shadows, readable foreground/muted text, mobile bounds, print/transparency/unsupported-blur fallbacks. No animation or scroll listener.
- `VehicleSpotlight.tsx`: explicit themed foreground on its existing secondary vehicle button for Night contrast; no data changes.
- New generated `dashboard-showroom-watermark.jpg`: unbranded illustrative showroom, created for this app; not an external copyrighted photo or inventory record. Existing customer-linked spotlight and honest fallback remain untouched.
- Admin image configuration deferred, as requested; safe bundled default only.

## Verification
- Actual signed-in owner manager dashboard. Before/after Day, Night and 390×844 mobile screenshots inspected; photo recognizable behind and between translucent panels; toolbar/sidebar unaffected.
- Real scroll at 1280×900: window scrollY > 0 and fixed image rectangle unchanged; central bounds x=242, y=68. Mobile no horizontal overflow; reduced-motion static.
- Leads navigation works and watermark absent on Leads. Existing dashboard selection/lead links preserved.
- 16 tests passed: UI preferences, direct dashboard routing and remediation release gates. Compilation signals OK.
- Consultant uses same exact-route shell treatment but authenticated consultant browser account unavailable; no role spoofing or new customer records.

Evidence in `screenshots/`: `before-day.png`, `after-day.png`, `after-day-scroll.png`, `after-night.png`, `after-mobile-day.png`, `after-mobile-night.png`.