# Deal Desk permissions and HiLine intake validation

## Verified status
- HiLine’s owner review saved successfully at 17:18:45 UTC November 15. Readback confirms DealerSync, HiLineMotors, dealersync-dealeriq.csv, CSV format, all 29 headers, exact `Photo Url List`, vehicle-field mapping and photo/source consent.
- Review is inactive; activation actor and time are empty. The source remains draft. No delivery or import is enabled.
- The reported 237 vehicles and 12,735 URLs are browser validation results, not stored CSV bytes or imported photo counts. The saved review stores headers/mapping, not that complete validation report.
- Live staging receipt and photo-transfer job tables are absent. Current shared backend is not an isolated testing environment. No verified secure Cloudways access or current CSV bytes are available here.
- Dealership roles currently support only owner, sales_manager, consultant and inventory_staff. Approval trigger recognizes only owner/sales_manager. Corporate administration’s MFA guard is present.
- 24 existing staging/access regression tests passed this turn. Preview build is OK. No production configuration, inventory, photos, legacy files or credentials changed. Owner ASSIGNED; not published.

## 1. Implement the owner’s Deal Desk matrix safely
- Preserve existing role grants and add separately assignable GM, GSM and Finance Manager roles; never silently convert users or substitute job titles for verified grants.
- Owner: settings and overrides. GM: full deal management/approvals. GSM: sales desking/approvals. Sales Manager: structure/negotiate/approve within configured dealer limits. Finance Manager: finance/F&I functions; discounts and price overrides require explicit delegation.
- Consultants can submit their own deals and read a minimal own-deal status view, without approval, overrides or unnecessary customer finance details.
- Add owner-controlled dealership limits and revocable delegated authority, with audited grant changes and decisions. Unconfigured limits fail closed for limited approvals rather than inventing dollar/percentage limits.
- Enforce capabilities at every direct database write and server action, including deal pencils, trades, documents, pricing, settings and AI. Do not expand the general manager helper globally, which would accidentally grant unrelated administration capabilities.
- Keep actual lender, credit, contracts and provider operations disabled until their existing provider prerequisites are met.

## 2. Prepare and validate HiLine’s existing intake contracts
- Reuse the existing staging and sanitized-byte photo intake; no replacement architecture or legacy reroute.
- Reconcile the staging proposal against the installed inactive-review function. The old proposal recreates the existing table and contains an older save function that changes source mapping; it must not overwrite the installed metadata-only save.
- Validate additive receipt/lease, photo-job/item/event and authorization contracts in disposable isolation, with synthetic dealer identities and bytes only. Preserve existing source/mapping data.
- Test signatures, bounded bodies, replay/idempotency, tenant/VIN/stock identity, lease contention, retry/partial failure, storage path isolation and rollback. Preserve corporate MFA in any migration history changes.
- Provision hosted private staging/photo storage only in a confirmed isolated environment. A draft is not proof of isolation; available draft creation currently states it shares live data. Do not apply these risky contracts to the shared backend to get past this blocker.
- When secure source access and isolated hosted storage are ready, read the completed Cloudways CSV without modifying it, build the three-vehicle canary manifest, download/sanitize/store actual covers and verify private objects plus approved galleries through the application.
- Do not enable full import, production endpoints or Cloudways scheduling before three-real-car validation and explicit owner activation. Reconcile current source rows against saved inventory before any full import; preserve permanent IDs, QR/history/manual overrides and soft-hide semantics.

## Technical validation
- Independent role/direct-API tests: each role, configured limit boundaries, delegated override expiration/revocation, own-deal status privacy, cross-dealer denial and audit records.
- Run existing staging/photo suites and disposable PostgreSQL contract tests; verify hosted storage separately rather than treating SQL/mock success as real ingestion.
- Browser-check consultant Trade-Ins/Inspect access under a real consultant session; current rendering checks used the owner's session, while classifier regressions passed.

## Dependencies and owner actions
- No need to upload/revalidate the mapping or click Save again: readback is verified.
- Developer-owned blocked dependencies: confirmed isolated hosted backend/storage and securely provisioned scoped Cloudways access. Passwords must never be pasted in chat or browser feed settings.
- Real canary requires the delivered CSV through that secure route; no claim of access or photo ingestion is justified yet.
- Owner must authorize production activation only after reviewed three-car evidence; no such activation is requested now.

HiLine integrations: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/integrations