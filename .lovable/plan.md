# Read-only D.A.I.V.E. systems audit

Scope: evidence-only audit of the live Dave/D.A.I.V.E. assistant. No code, data, config, secret or publish changes. Any test that could write (leads, handoffs, appointments, messages, photos) is excluded or run only against pure functions / existing unit tests.

## Method
1. Static inspection: `src/lib/dave/*` (road, needs, sales-brain, guardReply, vehicle-intel, visit, acquisition, languages, voice), `src/lib/deals/math.ts` + `dave.functions.ts`, follow-up/month-end modules, tool registrations for text and live voice relay.
2. Database (SELECT only): schema/policies for dave_*, vehicle_chats, vehicle_spec_sheets, vehicle_photos, followup_*, appointments, dealer_programs; recent row counts and error states.
3. Logs (read-only): server function logs, AI gateway request list for recent Dave calls/failures.
4. Runtime proof (safe): run existing vitest suites for Dave/deals/needs/guard/languages/month-end; call pure functions (needs extraction, guardReply, math) with the 10 sample questions offline. No live chat sessions are started, because starting one writes a chat row.
5. Towing case: trace whether "10,000-lb truck vs Buick Regal" is blocked by needs memory + guardReply + roomier/comparable filters, and whether configuration-specific towing data exists (expected: no verified source, towing = "verify").

## Report format
Saved to `docs/audits/daive-systems-audit-2026-11-16.md`, one row per area:
- VERIFIED WORKING (runtime evidence: test name/output or live log/DB row)
- IMPLEMENTED BUT UNTESTED (code exists, no runtime proof)
- BLOCKED/MISSING (exact missing provider, gate, secret or contract)

Areas: specs (dimensions/HP/safety), towing, inventory/DealerSync photos/stock/price, deal math (tax/fees/APR/term/down/trade/payoff), approval and discount guardrails, objection handling, appointments, CRM writes, handoffs, voice barge-in, customer memory, follow-up and month-end push, multilingual, dealer branding.

Plus: root causes for failures, blocked API pathways/dependencies, prioritized remediation list, and 10 sample customer questions with expected vs observed (offline) behavior. Static inspection and runtime proof are labelled separately; nothing is marked passing without output.

## Note
Writing the report file is the only project change; say if you prefer it delivered in chat only.
