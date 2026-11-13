# DealerIQ mobile-app readiness — 2026-11-13 (preview only, not published)

## Implemented
- Two separate installable apps, same backend/auth:
  - Consumer: `/take-dave.webmanifest` (id/scope `/take-dave`, "D.A.I.V.E."). Scope keeps shoppers out of CRM routes.
  - Dealership staff: `/manifest.webmanifest` (id `/app`), linked from `/auth`; role routing unchanged (RLS still enforces access).
- Silver DealerIQ car icons: 192/512 any + maskable, 180 apple-touch-icon, navy background.
- Install UI `InstallAppButton`: real `beforeinstallprompt` on Chrome/Edge/Android; Safari Share→Add to Home Screen steps on iOS; hides when standalone.
- Service worker via vite-plugin-pwa `generateSW` (`/sw.js`): precaches hashed JS/CSS + `/offline.html`; navigations NetworkFirst with offline-page fallback and pages are NOT stored; API/server-function/auth/storage responses never cached → no dealership or shopper data in the worker cache.
- Single guarded registrar `src/lib/pwa/register.ts`: never in dev, iframes, Lovable previews; `?sw=off` kill switch; 2 tests.
- Camera/gallery: inspection uses file inputs (`capture` + gallery). Microphone is requested only when the user taps dictation/voice (existing).

## Not verified
- Production build output of the service worker (verified only after the next build; check `/sw.js` after publish).
- Real iPhone/Android install, camera and mic behaviour — needs hardware testing. Known platform facts: iOS shows no install prompt (manual Add to Home Screen); iOS web push only works for home-screen apps on iOS 16.4+; iOS may evict local storage (IndexedDB inspections) after ~7 days of non-use unless installed.

## Pending
- Push notifications: no provider (FCM/APNs/Web Push VAPID), no subscription table, no consent UI, no sender. Needs provider choice, VAPID keys as secrets, per-user consent and opt-out, dealership-scoped staff alerts only.
- Native store packaging (Capacitor): wrap existing web app, native camera/mic permission strings (NSCameraUsageDescription, NSMicrophoneUsageDescription, Android runtime permissions), APNs/FCM, deep links, Apple/Google developer accounts.
- Store requirements: privacy policy review (draft `/privacy` exists, legal review pending), in-app account deletion (Apple 5.1.1(v) — not built), data-safety/privacy nutrition labels, screenshots (6.7"/5.5" iPhone, Android phone/tablet), feature graphic, age rating, support URL, review demo account.
- No App Store/Play submission has been made.
