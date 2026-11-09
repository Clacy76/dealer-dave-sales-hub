# Single Executive Assistant — staging MVP

## Use
Open the dealer `/d/<authorized-dealer-id>` or salesperson `/c/<authorized-dealer-id>` dashboard. Immediately below the compact vehicle spotlight is **DealerIQ Executive Assistant**, one illustrated identity with a persistent text composer. Existing AI Team routes and specialist studios remain secondary; Dave remains the customer-facing agent.

## Working
- Typed natural-language routing, deterministic rather than model-generated tool calls: inventory, customer/Dave activity, device-local today's appointments, visible customer pipeline and Facebook draft previews.
- `executiveRead` authenticates, verifies active owner/manager/salesperson role through the database, and reads only dealer-scoped data as the signed-in user under existing RLS. No service-role access, provider request, outbound, customer write or automatic write retry.
- Exact vehicle selection with year/make/model or stock/VIN matching, ambiguous matches require selection. Draft uses stored price, conditionally mentions availability, and displays only approved exact-dealer/vehicle photo paths; synthetic QA inventory shows Photo unavailable.
- Facebook copy is a factual local draft, not model creative generation or a saved/published post. Open marketing review reaches the existing Marketing workspace; no Meta connection is assumed.
- Real authorized Dave waiting conversations are polled every 30 seconds, only while the dashboard is mounted. No fixture alerts; actual conversation selection passes `?conversation=<id>` to the existing inbox, which re-reads under RLS.
- Lead entry and review are available, but the Confirm button is disabled. No consent presumed and no record saved. Follow-up/test-drive requests lead to explicit customer review, not a completed send/booking. QR requests open exact inventory tools for existing print review, never auto-create jobs.
- Existing model-backed assistant chat is secondary under Availability & limits, reusing AssistantDock and its authenticated/audited specialist infrastructure. This MVP does not add or claim commercial metering.

## Blocked, not completed
- Confirmed lead creation: connected backend is shared; owner requires no real customer mutations. Existing leads handler is a non-atomic customer/conversation insert, ignores duplicate-check and conversation errors, and has no durable idempotency. An approved isolated backend and atomic audited/idempotent create-lead operation are required before enabling this assistant commit. No migration is applied or proposed as production-ready here.
- Corporate independent agent switches, quotas/ceilings/entitlements: existing corporate catalog marks these blocked. No local toggles or invented usage numbers added. Future provider orchestration must reserve quota server-side before calls.
- Live salesperson/manager and cross-tenant authorization requires dedicated authorized test accounts. Active backend RLS policies were inspected read-only; owner end-to-end and anonymous-denial checks succeeded, role helper tests pass, but these do not prove all live principals.
- Voice, social publishing, automated outbound, finance decisions, payments/deletes remain unavailable. General unrestricted natural-language orchestration, saved Executive chat history, audit records for these new read-only lookups and AI-authored ad creative are not implemented; existing model chat/audit remains unchanged.
- Dave attribution uses current handler or stored customer source, not a new fabricated event stream. Customer pipeline summary is lead-status counts, not deal forecasting. Reads are capped at 500 vehicles/leads, 30 conversations and 50 appointments; large directories need existing full tools.

## Verification and evidence
26 tests across five files passed; latest preview build OK. Employee-role helper uses the existing `consultant` database role for salesperson access, alongside `owner` and `sales_manager`; no new role or permission schema was created.
Owner preview in QA Synthetic Motors: one portrait loaded; inventory candidates returned; real QA Honda stock T100 preview used its stored $22,500 price and explicit missing-image placeholder; marketing review opened; actual conversation selected; unsaved lead review stayed blocked; today's appointments/pipeline read; SMS action denied; salesperson dashboard loaded. No customer mutation requests or browser runtime errors. Anonymous dashboard redirected to sign-in.

Screenshots: `docs/ai-team/executive-screenshots/` (Day/Night, mobile, ad review, lead review). Browser script/log are temporary in `/tmp/browser/executive/`. Safety tests cover action modes, prohibited outbound/publication, missing prices, exact year and ambiguous models, employee-role allowlist, cross-dealer rejection and role-query errors. No publication, legacy changes, real customer mutations or schema migration.

## Changed files
- `src/lib/agents/executive.ts`, `executive.test.ts`, `executive.functions.ts`
- `src/lib/agents/access.ts`, `access.test.ts`
- `src/components/assistant/ExecutiveAssistant.tsx`, `AssistantDock.tsx`, `AGENTS.md`
- Dealer and consultant dashboard index routes; existing dealer conversations route gains validated optional selection.
- Root `AGENTS.md`, `roadmap.md`, this document and screenshots.