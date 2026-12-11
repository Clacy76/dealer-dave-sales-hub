# Auth links
- Auth email buttons point to `/auth/confirm` (click-to-confirm via `src/lib/auth/confirm-link.ts`) so email link scanners cannot consume one-time sign-up links; the 6-digit code path stays.
