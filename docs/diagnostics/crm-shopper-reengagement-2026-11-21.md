# CRM shopper re-engagement — preview only

## Status
- **Working:** Conversations now prominently exposes recent active D.A.I.V.E. sessions above all inbox filters, promotes recently observed sessions in the sidebar, and preserves stable selection/history. Existing 5-second page-scoped polling remains in use; background polling stays disabled.
- **Working:** saved transcript replies expose completed customer→assistant exchanges; admitted trailing customer turns remain pending until the saved reply arrives. Text/voice tags are displayed only where saved; no raw audio or guessed historic mode/time.
- **Working:** exact session transcript deep links resolve only from caller-visible session list rows. Missing/other-scope IDs show unavailable, never fall back to an unrelated transcript. All transcript queries still require membership plus explicit tenant/id filters and existing RLS.
- **Prepared, not activated:** accepted verified handoff/contact mapping and reassignment-aware once-per-engagement in-app alert workflow. Pure rules plus an internal transactional-store contract were implemented and tested with synthetic stored state and mocked notification insertion. There is **no production adapter, new endpoint, DB trigger or deployed persistence** for this workflow.
- **Blocked:** isolated database approval for verified-account/dealer/contact mapping, canonical assignment reconciliation, backend-issued new/resume engagement episode, durable global episode claim plus existing `alert_send` in the same transaction, and consumer app dealer-bound transcript contract.
- **Owner ASSIGNED:** Curtis's own verified account was restored for authenticated fixture browser checks, preserving prior platform/HiLine owner grants. No permission/owner changes. Server/RLS guards remain the authority; role-picker bypasses were not added. Live lower-role account permissions were not independently exercised this turn.
- **Unpublished:** no production customer writes, messages, notifications, sessions or schema changes. No paid provider call or device push. Existing unrelated branch work remains; whole-branch publication was not performed.

## Read-only diagnosis of existing persistence
- Normal `/v/{token}` text/live uses `vehicle_chats`; showroom and QR-backed website use `dave_qr_chats`. These sessions already feed the staff viewer independently of consented CRM submission; no duplicate CRM lead/thread is required to show them.
- Current `claim_handoff` locks the conversation, verifies same-dealer membership and existing contact ownership, assigns the conversation to the accepting user, and fills `customers.assigned_to` **only if previously null**. It preserves historic customer/conversation records and writes its existing system/audit events.
- A manager claiming a contact already assigned elsewhere can therefore leave customer/conversation assignees different. No production rule was changed. New mapping preparation fails closed on disagreement until authorized canonical reassignment is reconciled.
- `customers` has no verified consumer-account foreign key/mapping. `vehicle_chats.consumer_user_id` exists, but the prior verified-entry audit established anonymous/start access still needs atomic protection. Showroom chats lack consumer-account binding. Email/name matching is not identity proof and was not added.
- Existing `notifications` has `(user_id,dedupe_key)` unique constraint; `alert_send` checks active same-dealer membership and mute preferences. Existing `alerts_on_message` only handles CRM `conversation_messages` and dedupes in 5-minute buckets; it is not a once-per-public-session/resume engagement trigger.
- Recipient-keyed notification dedupe alone would allow reassignment to notify another user for the same episode. Proposed internal workflow requires a **global dealer/session/episode engagement claim independent of recipient**, committed atomically with notification insertion. No notification infrastructure was replaced.
- Existing `alert_route` may choose manager/pool fallbacks for unassigned work. New re-engagement preparation explicitly targets only the current active canonical assigned rep; it never invokes fallback routing for an unassigned shopper.

## Implemented preparation rules
- Mapping is keyed by verified shopper account and exact dealer, to the already authorized contact; accepted/acknowledged handoff, contact consent and reconciled active assignment are mandatory. Reuse existing mapping; conflict requires authorized review rather than overwriting historical contacts. No names, emails or copied rep owner in mapping.
- Engagement receipt must describe a persisted actual shopper turn with verified session identity, dealer/contact binding and accepted review disclosure. Page opens, scan, greeting/assistant turns, pending unsaved input and per-message browser events do not alert.
- Contact/mapping/assignment are re-read inside the internal atomic transaction. The active canonical current rep is used, not an original attribution, cached user, former rep or browser recipient. Original thread remains preserved.
- Backend creates an immutable engagement episode on genuinely new/resumed sessions, not each message. Stable key is `shopper-engaged:<dealer>:<kind>:<session>:<episode>`; repeat turns/retries and reassignment within an already-notified episode do not alert twice. A later new session or genuine resumed episode can notify the current rep.
- Mocked alert uses existing `customer_message` kind, normal priority and canonical conversation entity, with deep link to the actual saved shopper session. Message contains no transcript or contact details. Existing `alert_send` preference handling remains authoritative in the future adapter.
- Personal consumer app is explicitly not connected until an authorized persisted dealer-bound transcript/identity/ownership contract exists. No fake thread or notification is created for it.
- Internal transaction preparation rolls back a dedupe claim when mocked insertion fails. This is a fixture demonstration, **not proof of durable database concurrency/rollback**; isolated SQL tests are still required.

## Exact entry points and staff destinations
- Staff Conversations: https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/conversations
- Vehicle transcript pointer: `/d/{dealershipId}/conversations?shopperSession={vehicle_chat_id}&sessionKind=vehicle`
- Showroom/website transcript pointer: `/d/{dealershipId}/conversations?shopperSession={dave_qr_chat_id}&sessionKind=website`
- Existing canonical CRM pointer remains `/d/{dealershipId}/conversations?conversation={conversation_id}`; existing thread/handoff controls untouched.
- Normal vehicle QR: `/v/{token}` text and live delegated replies. Application admission remains fail-closed pending prior isolated identity work.
- General showroom QR: `/g/{signToken}` → `/talk/{signToken}`; session starts/turns still require pending verified admission.
- Website variant: `/talk/{signToken}?src=website` and HiLine `/embed/hiline`; existing exact-origin/tenant/optional verified VIN matching remain unchanged.
- Authenticated consumer: `/my-chats` can read account-linked vehicle chats; personal app chat has no connected CRM persistence/re-engagement path and is blocked in preparation.

## Tests actually run
- `bunx vitest run src/lib/crm src/lib/alerts src/lib/consumer/qr-entry-handlers.test.ts`: **90 tests / 13 files passed**.
- New handoff/mapping tests: reuse (no duplicate contact), accepted/consented/verified checks, conflict preservation, each cross-dealer binding, assignment disagreement and inactive rep denial.
- Mocked two-session test: accepted handoff maps shopper; session one notifies rep A once; retries/later turns do not notify; reassignment to rep B within same episode does not notify again; new website session two notifies only B once; original mapping/thread unchanged.
- Additional cases: backend resume episode, page/greeting/pending-turn denial, no missing/inactive/former rep, missing consent/disclosure/unverified shopper, dealer/token/contact substitution, unsupported consumer app, atomic fixture rollback/retry and stable alert key.
- Existing real server-reader tests: nonmember denial before query, explicit other-tenant/id filter, existing consultant vehicle scope and assigned-only showroom scope; these model RLS behavior and do not certify live policies under a second actual account.
- Browser checks with Curtis's authenticated session and mocked session/transcript fixtures: **390×844 phone and 1280×1800 desktop**. Active overview present, stable selection despite reorder, completed reply auto-updated, historical transcript selectable, website voice tag shown, deep-link historical selection and unavailable guessed-session denial, zero page errors/overflow. Existing shell `alerts_sweep` POSTs blocked before execution; no notifications/contact writes.
- Screenshots under `/tmp/browser/crm-reengagement/` were inspected for active overview/transcript presentation. No private transcript bodies were read from production.
- Latest observed build is **build OK**, `git diff --check` clean. No unresolved build errors.

## Exact remaining prerequisite
Approve an **isolated backend validation environment** for the already pending verified QR session contract, canonical verified-account↔same-dealer contact mapping tied to existing accepted handoff/consent, canonical reassignment resolution, backend-issued engagement/resume episode and durable global claim + existing notification insertion in one database transaction. Validate real roles, cross-tenant denial, concurrent engagement/reassignment/retry and failure rollback there. Then wire the approved handler into actual persisted shopper-turn paths; never page-load/browser notification effects. Consumer app needs its own authorized persisted dealer session contract before inclusion. No shared production migration or whole-branch publication authorized by this request.