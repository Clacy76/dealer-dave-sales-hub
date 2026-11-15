# DealerIQ contrast repair — preview

## Implemented
- Shared Day/Night status, input boundary and primary tokens strengthened. White primary-button text on HiLine's green now measures 5.21:1 (previously 4.43:1).
- Foreground/background: Day 15.03:1, Night 16.75:1. Muted text/card: Day 7.15:1, Night 7.73:1. Warning/card: 8.21:1 / 10.79:1. Success/card: 7.75:1 / 10.02:1. Input/background: 4.20:1 / 5.78:1.
- Dashboard text canvas and photo-review section have solid theme-aware backing. Photography remains decorative and cannot set text contrast. Toolbar is opaque branded paint; sidebar photo tint strengthened.
- Inputs, selects and textareas have explicit theme surfaces, placeholder colors and borders. Disabled controls retain legible text without group opacity. Focus outlines and navigation icons are strengthened.

## Actual verification
- `scripts/accessibility/check_contrast.py` passed token-ratio assertions on 12 signed-in HiLine paths in both themes: `/d/{id}`, `/integrations`, `/inventory`, `/print`, `/leads`, `/trade-ins`, `/inspect`, `/inventory-manager`, `/deals`, `/conversations`, `/onboarding`, `/admin` (suffixes relative to `/d/{id}`).
- Captures stored privately in `/tmp/browser/contrast`; inspected dashboard, integrations and mobile integrations. Earlier short-wait blank captures were discarded as evidence; rerun waits for workspace content.
- Mobile integrations checked at 390×844 in both themes: no horizontal overflow.
- Actual Mode → Night/Day controls and reload persistence passed after allowing account saves to complete. Six existing UI preference tests passed. Latest preview build OK.

## Limits
- This is not a completed audit of every one of the project's 86 route files, every palette, modal, tooltip, populated finance/customer record or every composite pixel. Shared corrections affect all token consumers, but per-element WCAG certification is not claimed.
- Local photo-review populated CSV results were not exercised with the owner's real CSV, which is unavailable here. Corporate admin and external Academy pages were not audited as authenticated content; Academy link styling inherits shell corrections.
- No inventory/feed/business logic changes or publication. Owner ASSIGNED; live site remains unchanged.