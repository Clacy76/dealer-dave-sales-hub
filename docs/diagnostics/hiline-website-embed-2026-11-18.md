# HiLine website Dave handoff — November 18, 2026

## Exact site and evidence
Official company site: **https://www.hilinemotorsinc.com**. Root returned 200; `https://hilinemotorsinc.com` returned 301 to the www origin. Public company profile linked that website; actual site content identified Hi Line Motors / Plano and DealerSync inventory. No website was saved into dealership settings (currently null).

Current site includes **SalesCaptain “Text Us”** assets. No external website edits, incumbent removals, credentials or new leads were performed. Inspected official detail page `/pre-owned-cars/detail/2019-Porsche-Panamera/1618145`, which has exact `<meta itemprop="vehicleIdentificationNumber" content="WP0AE2A78KL123981">`. Site lists 243 vehicles; DealerIQ has its independent authorized inventory copy, so discrepancies fail closed rather than trust website price/availability.

## Prepared implementation
- Public launcher `/hiline-dave.js`, exact-origin restricted, installs once, lazy iframe loading after click; isolated shadow styling, phone-sized panel, close/Escape and always-visible direct-open fallback.
- Dedicated `/embed/hiline` public page pinned to HiLine tenant and existing approved Showroom Dave sign. Server checks exact sign tenant/active/no salesperson; context must pass existing approved internal-Dave/active-dealer checks.
- HTTP CSP `frame-ancestors https://www.hilinemotorsinc.com` only on this page, no-store/no-referrer/noindex. No global framing/CSRF/auth bypass. No arbitrary tenant/sign/URL query parameters.
- Parent handshake verifies both exact event origin and iframe/window source. Only optional VIN and public tenant ID cross into iframe; no session secrets, transcript, contacts, CRM tokens or customer identity return to parent.
- Website VIN from explicit provider binding, exact meta microdata or unambiguous JSON-LD is matched server-side to one fresh public available same-dealer vehicle, excluding missing/nonpublic/stale/cross-tenant units. Website prices and provider IDs are never imported. Unknown VIN falls back to general store chat.
- Shared existing `DealerQrChat`, `qrChatStart/Inventory/Turn/Submit`, shopping safeguards and CRM atomic consented submission. Optional matched website VIN sets request vehicle UUID and public-token chat context; model is not called just to initialize context. Customer's first actual message carries the same established selection marker, subject to existing server scope checks.
- Existing QR behavior is unchanged when the optional website prop is absent. Existing vehicle route remains unchanged. No schema changes or new privileged lead endpoint.
- Reuses showroom sign: reporting still says Showroom Dave/general QR, not separate website analytics. Sessions remain in-memory and do not imply cross-device identity or resume after refresh; close/reopen keeps the mounted session only.

## Ready-to-install snippet
After Curtis publishes and hosted checks succeed, the authorized website administrator adds once before `</body>`:

```html
<script defer src="https://newlook.dealeriq.co/hiline-dave.js"></script>
```

Downloadable handoff: https://newlook.dealeriq.co/hiline-dave-install.txt (available after publication).
Direct fallback available now: https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2

Ask the authorized HiLine/DealerSync website administrator to use an approved-origin staging/test page first and allow `https://newlook.dealeriq.co` in **script-src/frame-src** if restricted. The site's existing `frame-ancestors 'self' *.dealersync.com` controls who frames the dealer site, not its allowed child frames; do not change it to solve an unrelated embed policy. Non-www redirects; staging/preview origins need separately reviewed allowlisting. Keep SalesCaptain active until Sammy approves tested replacement; current bottom-right launchers may overlap if both installed live.

## Verification actually run
- **31 tests / four files passed**: exact-origin/tenant/invalid-VIN rejection, no identity inference, general store behavior, duplicate launcher protection/lazy loading/close, existing shopping/entry rules.
- Chromium fixture hosted at exact official origin (intercepted HTML, not modifying live site), using actual launcher with only chat origin replaced to localhost: parent handshake, real server-side exact `W1KZF8EB9NB044255` HiLine VIN resolution, actual anonymous start and store inventory read, consent browser validation without submission, close/reopen, 1280×1800 desktop and 390×844 mobile.
- Unauthorized parent blocked by actual local CSP. Direct `/embed/hiline` shows fallback rather than enabling chat absent trusted parent. Local response header verified exact frame policy and no-store. Zero page errors.
- Test-only Chromium `--disable-features=LocalNetworkAccessChecks` was needed because public-https parent to localhost is normally blocked; it is **not** an app/production setting or security relaxation in shipped code.
- No AI turn/paid model call, lead submit, employee alert, role grant or physical site modification. Anonymous test chat rows use existing session infrastructure; no customer records created.
- Automatic preview build OK after correction; no unresolved errors.

## Remaining readiness
**Prepared, not installed/published.** Curtis owner **ASSIGNED unchanged**. Frontend publication required for script/embed/install handoff. Hosted edge CSP/X-Frame-Options must be checked after publish (existing deployed `/talk/` has no frame restriction, but new `/embed/hiline` is not deployed yet). Website-admin insertion/CSP and incumbent coexistence remain external steps. Physical Android/iOS/Safari third-party framing, audible voice, and actual consented CRM delivery were not executed; existing submission was reused and source-audited, not sent. Legal disclosures remain current review drafts.