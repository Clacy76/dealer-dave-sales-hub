# DealerIQ 2.0 migration readiness — Hiline Motors and Volkswagen of Richardson

> **Historical checklist — not current release clearance.** November 9 revised first-dealer target is Volkswagen of Richardson, tentatively November 10/11 (Wednesday preferred). Current authority: [controlled onboarding runbook](onboarding/volkswagen-richardson.md) and [remediation gates](remediation/sprint-results.md). Feed/QR/customer-facing readiness claims below are superseded by those blockers; no signed access permission, source or three-hour window is confirmed. No automatic 30-day cutover or tenant creation is approved.

Legacy DealerIQ stays live until both dealerships pass testing. No production data is migrated, nothing is published, and no domain is switched without written authorization.

## Go/no-go gates
| Gate | Status |
|---|---|
| Dealer isolation (row-level security and SQL tests) | Working |
| Password reset (`/reset-password`) | Working; emails come from the default sender until a sender domain is verified |
| Permanent QR `/v/{token}`, verified redirect, safe fallback, scan log | Working; a test scan was recorded |
| Stable published domain for printing permanent QR codes | Blocked: needs owner decision |
| Dealer inventory export plus old QR URL list for each dealership | Blocked: dealer must supply |
| Verified destination mapping per vehicle | Needs Configuration |
| Inventory feed per dealership (approved and tested) | Foundation working; real provider feed and credentials needed |
| Phone scan and physical print test | Not done |
| Security scan clean | Run before go-live |
| Synthetic QA dealership removed from the dealer view | Pending |

## Per-dealer cutover
1. Onboard the tenant through the existing create-dealership flow and invite staff.
2. Stage the authorized inventory export through CSV import; reconcile VIN and stock counts; get sign-off from the manager.
3. Map verified legacy vehicle URLs; the permanent QR redirects to them.
4. Pilot 10 vehicles: print, apply, phone scan, check the scan log.
5. Re-sticker in batches; legacy runs in parallel for 30 days.

## Rollback
- The permanent QR only redirects to the stored verified destination, so pointing a vehicle back to its legacy URL keeps printed stickers valid.
- Imports never delete; scans and print history are kept.
- Tenants can be deactivated without deleting their data.
