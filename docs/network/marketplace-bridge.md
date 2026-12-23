# DealerIQ Marketplace network: contract for the marketplace catalog project

Status: built in DealerIQ Platform (this project), **switched off** (`MARKETPLACE_NETWORK_READY = false`). The database proposal `docs/remediation/16-marketplace-network.sql` is **not applied**. The marketplace catalog project (`52f48287-…`) has not been changed.

## Who owns what
- **DealerIQ Platform (canonical):** shopper sign-in (emailed code), My Garage, employer/lender enrollment and approval, dealer participation and consent, requests, offers, selection.
- **Marketplace catalog:** public browsing only. It keeps no DealerIQ account, session, garage, request or offer data.
- The two databases are never read across projects. No service key, session token, user id, email, phone, credit or bank detail crosses between the sites.

## The only handoff: a plain link to `/network`
`https://<platform primary address>/network?ref=<code>&v=<token>|listing=<ref>&back=<url>` — every part optional.

| Part | Meaning | Rule |
| --- | --- | --- |
| `ref` | Employer/lender link code | 20 lowercase hex characters. Checked on the server; only an approved, unrevoked organization answers. Grants nothing. |
| `v` | This platform's permanent public vehicle token | 8–32 lowercase letters/digits. Preferred. |
| `listing` | Marketplace listing reference | 6–64 of `A-Z a-z 0-9 _ -`. Used only when `v` is absent and only if a row exists in `network_listing_map`. |
| `back` | Where "Back to the marketplace" goes | Kept only if its exact https origin is in `NETWORK_RETURN_ORIGINS` (`src/lib/network/network.ts`), which is empty today. |

Anything else in the address is ignored. The marketplace needs no API call and no credential to build this link.

## What `/network` does with it
1. Server looks up `ref` (`network_code_info`) and the vehicle (`network_vehicle_ref`). A vehicle answers only while its own dealership has joined with display consent and is active, and the car is available, visible to customers and present in the dealership's latest inventory. Unmapped, sold, stale, withdrawn or unauthorized listings answer nothing and the page says the vehicle is not available.
2. The visitor verifies their email with the existing code step (same account as My Garage). No second identity.
3. After verification the server records the organization the visitor came through (first valid link only) and the visitor can save the exact car to My Garage. Saving creates no lead.
4. Requests and offers happen only in My Garage on this platform.

## Before the second build may link here (blockers, none bypassed)
1. Owner approval to apply `16-marketplace-network.sql` after isolated validation, then turn on `MARKETPLACE_NETWORK_READY`.
2. Add the marketplace's exact production origin to `NETWORK_RETURN_ORIGINS`.
3. Listing mapping: the marketplace's 27,781 listings are scraped and **not dealer-authorized**; none may be mapped or shown as participating. A listing may be mapped only to a vehicle that already exists here from the dealership's own feed/import, for a dealership whose manager has joined. Filling `network_listing_map` needs a separately approved server-side step (no cross-project database access exists or was created). Until then the marketplace should pass `v` only where it genuinely knows this platform's token, otherwise link to `/network` without a vehicle.
4. A marketplace-only (free) dealership needs a workspace limited to inventory and Marketplace. Tenant package enforcement is still locked (`src/lib/packages`), so free stores cannot be created yet; existing dealerships can join from their current workspace.
5. Email for network events is not built (`NETWORK_EMAIL_ENABLED = false`); rows are only held in `network_outbox`.
6. Network terms shown at enrollment are a draft pending legal review.

## Second-build checklist (marketplace project)
- Add a "Save / get offers with DealerIQ" link built exactly as above; open in the same tab.
- Never send or accept identity, session or contact data; never embed DealerIQ pages in a frame.
- Show the link only for listings with a known token or mapping; otherwise link without a vehicle.
- Do not label scraped stores as partners or "participating".

## Status, Dec 23 2026
Only employer enrollment is released in the main project (migration 0159). `/network?ref=<code>` now resolves an approved employer's name and lets a verified visitor choose to be counted. `v=`, `listing=` and `back=` are still ignored: vehicle references answer nothing, the return allowlist is empty, and no marketplace change is needed or expected for this release.
