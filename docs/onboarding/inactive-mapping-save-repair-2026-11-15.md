# Inactive owner mapping save repair

Missing table and exact 14-argument save RPC confirmed in the live database. Migration 0062 creates only review metadata, owner-scoped SELECT and the authenticated security-definer save function. Existing draft source is unchanged. Every save stays inactive, clears activation attribution and audits the review. Source mapping/status, inventory, photo storage, delivery jobs, Cloudways and legacy are untouched. Existing platform-admin MFA guard was verified already captured in migration 0045 and preserved.

Validation: disposable schema applied twice; exact applied migration then tested with owner saves/re-saves, anonymous/non-owner denial, active-source denial, single-row upsert, false active flag, no source mutation, denied direct UPDATE. 38 affected TypeScript tests passed. Live table/function existence confirmed; signed-in Data API no-write probe resolved the RPC and returned expected 42501 for a nonexistent source rather than schema-cache failure. Preview page rendered and save button exists. Latest build OK at 17:16:40 UTC.

The real 29 headers are still only in the owner's browser, not this environment. No fabricated mapping was saved to HiLine. Owner should retry Save owner mapping · keep inactive in the same validated session; if the page was refreshed, select the same CSV and validate again. Actual real-data successful UI save/readback remains unverified until that retry.

Owner ASSIGNED. Database repair applied to the shared backend; frontend status handling is preview-only, not published. Delivery staging and photo intake remain unprovisioned and locked.

Preview integrations: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/integrations