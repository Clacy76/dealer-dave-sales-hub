<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Staff chat uses tenant/participant RPCs, not direct writes or global role bypass.
- CRM voice uses shared Dave media and authenticated read-only SDK relay; Academy launch never passes CRM tokens or invents progress.
- Month-End Push is a manager-authorized read-only audience preview with explicit browser-session draft controls; no campaign writes or dispatch until durable shared follow-up leases, suppression/dedupe and provider reconciliation pass isolated validation.
- Photo CSV review is local metadata-only with exact HiLine identity matching and explicit host/rights scopes; source approval never authorizes retrieval or activation, keeping protected egress and durable validation separate.
- HiLine photos: Cloudways-local PHP bridge signs requests with its own Ed25519 key (owner registers public key only; single-use nonces) and uploads GD-re-encoded JPEGs; jobs run as the approving owner, receipts prove VIN+stock without inventory writes, bulk needs owner-passed canary + typed approval. No shared secrets/SFTP.
- DealerSync photo provenance resolves the exact source header in review and server-side saved mapping; phase capacities follow the supported vehicle/per-vehicle limits, avoiding obsolete snapshot totals that reject newer feeds.
- Inactive feed mapping saves use an owner-authorized metadata-only RPC without modifying source mapping/status or provisioning intake; absent delivery tables must not prevent reading the saved review.
- Integration provider visibility uses an explicit dealership-ID allowlist in provider-visibility.ts; provider preparation stays separate from database authorization and feed activation, avoiding name-based scope and shared-backend changes.
- Dealership data isolation is enforced in Postgres RLS via security-definer helpers (`is_member`, `has_dealership_role`, `has_role`); never rely on hidden navigation for access control.
- Platform roles live in `user_roles`; dealership roles live in `memberships` (per dealership/location). Never store roles on profiles.
- Privileged multi-row writes (create dealership, accept invitation) go through security-definer RPCs that validate `auth.uid()`.
- Unbuilt modules render `ModulePlaceholder` with their phase/status from `src/lib/modules.ts`; never present a planned feature as working.
- Authenticated pages live under `src/routes/_authenticated` with `ssr: false` because the session is browser-held.
- Dealership workspace is `/d/$dealershipId`, consultant workspace is `/c/$dealershipId`, platform admin is `/admin`.
- Shared consultant dealer pages use the same path classifier for access and shell selection, preventing allowed tools from falling through to the management-only shell; database authorization remains unchanged.
- Inventory imports commit only through the `commit_inventory_import` RPC (atomic, idempotent, VIN-then-stock matching, conflicts recorded not applied, `manual_overrides` respected); never delete or mark sold from a missing record — only flag `missing_since` after a clean complete snapshot.
- Vehicle `id` and `public_token` are permanent; the public `/v/$token` resolver (security-definer `resolve_vehicle_qr`) redirects only to a verified dealer-matched https destination or shows a fallback, so printed QR stays valid across platform changes.
- Vehicle photos live in the private `vehicle-photos` bucket at `<dealership_id>/<vehicle_id>/<file>`; public display only for `approved` photos via a server-side path.
- Print mappings, immutable template versions and exact print snapshots live in dealer-scoped tables; production print jobs are authorized and validated by an RPC so UI bypass cannot authorize an unmapped target.
- Print layout geometry and safety checks are pure modules; client canvas rasterization preserves Unicode/fonts in physical-size PDFs and square high-contrast QR with four-module margins.
- Individual-label output: one snapshot item per template-size PDF page; printer choice stays with the device driver.
- Sticker starter designs use editable element presets; vehicle photo backgrounds resolve only the snapshot's approved photo, while generated sample imagery is limited to TEST designer proofs.

- Inventory feeds: `feed_sources` (dealer-scoped, RLS) with credentials only in service-role `feed_source_secrets`; activation only via owner `approve_feed_source`; unattended imports go through service-role `commit_feed_import`, which runs `commit_inventory_import` as the approving owner, so feed imports keep the same safety rules as CSV. Ingestion: `src/lib/feeds/ingest.server.ts`.
- Scheduled SFTP pulls reuse the pinned-host direct adapter and the same gated importer; unchanged or stale files skip without inventory writes, and the external relay remains optional rather than an activation bypass.
- CRM/deals: leads, conversations (append-only messages; Dave/system messages only from server/triggers), deals with immutable `deal_pencils`; approval and status rules enforced by the `deal_guard` trigger (approval fields are trigger-written only), audit rows written by triggers. Payment/tax math is pure in `src/lib/deals/math.ts` with tests. `lenders.integration_status` can never be live; credit submission stays disabled until a compliant provider is approved.
- Dave deal tool (`src/lib/deals/dave.functions.ts`) runs as the signed-in user under RLS, only creates new pencils from the latest saved pencil by changing term/down/stated APR, computes numbers with `math.ts` (never the model), and audits each call.
- Salesperson workspace: handoff lifecycle fields on `conversations` are trigger-written (`handoff_guard`); claiming only via `claim_handoff` RPC; `assignment_guard` lets only managers reassign. Copilot (`src/lib/agents/copilot.functions.ts`) runs as the user under RLS through the `AgentProvider` adapter in `workforce.server.ts`; it proposes only, and the UI writes after user confirmation. Closer persona is ported code in `personas.server.ts` (no cross-project link).
- In-app AI assistant: one `AssistantDock` (mounted in `/c` and `/d` layouts) with agents from `src/lib/agents/catalog.ts`; pages pass only focus ids via `useAssistantFocus`, `assistant.functions.ts` re-reads context under RLS, stores per-user threads in `assistant_threads/messages`, and writes proposed actions only on explicit confirm (audited). Desk Manager is staff-only.
- Handoffs from any screen use `HandoffControls` (request → `claim_handoff` → acknowledge), so DB triggers stay the only authority and audit source. Synthetic sample vehicle photos are captioned `SYNTHETIC SAMPLE…`, never approved, and badged in the UI.
- Marketing, HarborShield gifts and deal paperwork (`deal_documents`, status only, no SSN/DOB) change state only via security-definer RPCs; real items never advance without a connected provider.
- `/c/$id` is the calm home; dense tools in `/c/$id/workspace`.
- Resolve default dashboard destinations from active memberships and the user's last authorized dealership; `/app?switch=true` alone opens the explicit picker, so login and legacy dashboard aliases never show an intermediary hub.
- Dashboard photography is resolved from the selected customer's vehicle; illustrative showroom fallbacks are explicitly labeled and never presented as inventory, preventing mismatched-car claims.
- Opportunity map: city/ZIP only; `getAreaCentroids` geocodes keys from RLS-visible rows, cached in `geo_cache`.
- UI prefs: `src/lib/ui-prefs.ts` + `src/lib/i18n`; saved in localStorage + `profiles.ui_prefs`; user choice beats `dealerships.brand_palette`.
- WorkspaceShell owns full-width branded navigation; dedicated shell tokens derive from palette independently of content light/dark tokens, keeping every workspace route consistent.
- Dashboard-only stationary decorative photo is bounded to central canvas in WorkspaceShell; tokenized glass surfaces never replace customer inventory imagery or navigation branding.
- Clear and cancel permission-scoped queries before exposing a new auth principal and before sign-out; browser caches are outside database RLS.
- Anonymous document bodies must be capped by received bytes before multipart parsing; Content-Length alone is not an enforceable limit.
- Follow-up task completion requires a confirmed successful insert; a rejected task write must never be marked sent.
- Release gates in `src/lib/release-gates.ts` hard-disable unsafe public document intake, live feeds and dispatch until security prerequisites pass; public vehicle-QR submission was owner-enabled Nov 10 2026 (`CUSTOMER_QR_SUBMISSION_ENABLED`); secrets cannot bypass these locks.
- Remediation SQL lives as unapplied proposals in `docs/remediation`, outside migration journals; shared-backend safety requires isolated validation before applying through the migration tool.
- Repeat QR inquiry vehicle context reads RLS-visible submitted chat facts until a nullable immutable conversation vehicle FK is deployed; explicit no-selection never inherits a prior customer vehicle.
- Feed hostname syntax is not SSRF protection; exact allowlists remain default empty and direct network fetch is blocked until a verified DNS/connected-IP enforcing egress path exists.
- Executive dashboard tools are read-only; unsafe shared-backend writes stay blocked.
- Dealer programs/protection products: dealer-scoped tables; Dave applies special APR only via server-checked `rateProgramFor`. Dashboard layout uses per-user/dashboard profiles.ui_prefs with serialized saves and a local cache; appearance saves preserve layouts and save failures stay visible.
- Customer vehicle proofs use browser-only Demo Inventory Manager fixtures; public vehicle fallback exposes resolver fields only, with no privileged inventory bridge. Customer budget math uses pure monthlyPayment with explicit assumptions; live credit/rate/capture requires approved server contracts.
- Renquest rules: `src/lib/renquest/AGENTS.md`; consumer rules: `src/lib/consumer/AGENTS.md`; Dave visit and service acquisition rules: `src/lib/dave/AGENTS.md`.
- Documentation hub content lives in `src/lib/docs/catalog.ts` (guides, topics, audience filter); PDFs/screenshots are lovable-assets pointers, so hub role-filtering is convenience only, not access control.
- Onboarding rules live in `src/lib/onboarding/AGENTS.md`; prepared setup is not provider approval or activation. Drive review rules live in `src/lib/feeds/AGENTS.md`; audit evidence never authorizes ingestion.
- DealerIQ Sales internal CRM rules: `src/lib/sales/AGENTS.md`.
- Tenant package rules: `src/lib/packages/AGENTS.md`.
- Support ticket rules: `src/lib/support/AGENTS.md`.
- Baseball Sales League rules: `src/lib/league/AGENTS.md`.
- Digital Lot Traffic and D.A.V.E. Guest Mode rules: `src/lib/traffic/AGENTS.md`.
- My Garage (verified shopper's private saved vehicles) rules: `src/lib/garage/AGENTS.md`.
- Explore More is the shared bilingual `ExploreMoreStrip`; its fixed partner URLs never carry shopper, garage, dealership or session data, cards open only on explicit tile taps, and garage saves never auto-open the panel.

- Dealership badge design choices and scoping live in src/lib/cards/lanyard-template.ts; the shared print renderer consumes presentation-only fields, preserving existing card identity, permissions and Avery geometry.

- SFTP manual imports activate inactive sources through the caller-authorized activation RPC (store manager or MFA platform admin), without a separate owner-signoff stage; connection/password/mapping/test checks and existing importer safety remain authoritative. Other feed types retain owner approval.

- Internal Sales partner/campaign data uses separate `diq_sales_partners`, contacts and campaign tables under the existing Sales role, not tenant roles; checked RPCs own approval, versioned audiences, simulation messages and append-only history, and campaign live-send fails closed without any network path. This preserves business-development ownership and prevents customer/finance data access or accidental email.
- DealerIQ Marketplace network rules: `src/lib/network/AGENTS.md`.
- UK/Europe profiles and styles are presentation-only; the selector never changes auth, pricing or data routing, and previews never connect to US transactions.
