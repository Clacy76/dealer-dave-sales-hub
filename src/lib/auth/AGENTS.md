# Auth links
- Auth email buttons point to `/auth/confirm` (click-to-confirm via `src/lib/auth/confirm-link.ts`) so email link scanners cannot consume one-time sign-up links; the 6-digit code path stays.
- Forgot password goes through `requestPasswordReset`: with a saved staff recovery email it sends one click-to-confirm reset link to both work and recovery addresses; otherwise the standard reset. Response is identical either way, and redirects only to DealerIQ/preview hosts.
- Recovery confirm must keep `/reset-password` (including nested `?next=`) as the post-confirm destination and open that page after verify — never route recovery through `/auth`, which would skip the new-password form once the session already exists.
