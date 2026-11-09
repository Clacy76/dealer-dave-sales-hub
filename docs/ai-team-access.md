# AI Team access — staging

## Click path and routes
- Dashboard → **AI Team** directly below Dashboard in the sidebar.
- **Meet Your AI Team** sits directly below the vehicle spotlight on dealer and salesperson dashboards. Advanced usage and safety details collapse.
- Dealer directory: `/d/$dealershipId/ai-team`.
- Salesperson directory: `/c/$dealershipId/ai-team`.
- Dave configuration: existing `/d/$dealershipId/dave` (owner/sales manager only).
- Marketing: existing `/d/$dealershipId/marketing` or `/c/$dealershipId/marketing`.
- Follow-up: existing `/d/$dealershipId/follow-up` (cadence configuration only; dispatch disabled).
- Corporate: `/super-admin` → **AI oversight** (verified platform role, read-only).
- Closer, Relay and Desk Open buttons select the actual persona in the existing AssistantDock; no duplicate chat workspace.

## Functional status
| Tool | Status | Scope |
|---|---|---|
| Dave | Needs setup | Existing manager-only persona/workflow/version studio and sandbox; public launch remains paused |
| Closer | Ready | Sales Copilot; real internal coaching reply verified |
| Relay | Ready | BDC support; real reminder draft verified, nothing sent |
| Desk | Ready | Owner/manager-only deal coaching; real internal reply verified |
| Dealer Marketing | Ready — Drafts | Existing draft/approval UI; automatic publishing disconnected. Link verified; generation not rerun this sprint |
| Dave Follow-Up | Disabled | Cadence/consent/queue controls available; hard release gate keeps dispatch off |
| Voice / service / finance specialists | Not live / unavailable | No fictional agent cards; no credit submission or customer outbound enabled |

Usage, costs and monthly limits are unavailable, not zero or unlimited. Dealer-wide agent switches, permission editing, subscription entitlements, independent Dave pause and corporate-enforced budgets remain blocked pending isolated audited migrations. Existing Dave stage configuration, QR settings and follow-up pauses are not advertised as a universal agent kill switch.

## Authorization and verification
Existing authenticated workspace gates and RLS retained. Tightened assistant Desk authorization to `is_dealer_manager`, excluding inventory staff (the old generic `is_dealer_staff` helper included them); chat and action endpoints both recheck membership and role, fail closed on helper errors. Existing thread reuse must match requested dealer and persona. No database migration applied; preexisting direct database thread policies remain broader and need isolated review, so full database permission remediation is not claimed.

19 targeted tests pass: team visibility, manager access, no-role denial, cross-dealer helper denial, role error denial, dispatch status and existing proposal/persona/corporate rules. Signed-in owner verified sidebar → directory → Relay/Closer/Desk → real saved replies, Dave Studio navigation, marketing destination, corporate oversight, consultant directory as owner, mobile menu navigation and anonymous auth redirect. No actions confirmed and no customers/tasks/appointments created; only internal assistant threads/messages and their normal audit entries were written. Separate salesperson/manager/cross-tenant browser verification remains blocked by test-account availability. No runtime page errors or mobile overflow; preview build OK.

Screenshots: `docs/ai-team/screenshots/` (Day, Night, mobile, dashboard panel, three replies, corporate oversight). No publication or legacy changes.

## Files
New: `src/components/assistant/AiTeam.tsx`, its directory `AGENTS.md`, both `*.ai-team.tsx` routes, `src/lib/agents/team.ts`, `team.test.ts`, `access.ts`, `access.test.ts`.

Updated: `AssistantDock.tsx`, `WorkspaceShell.tsx`, dealer/consultant layouts and dashboard index routes, `CorporateConsole.tsx`, `assistant.functions.ts`, `src/styles.css`, `roadmap.md`.