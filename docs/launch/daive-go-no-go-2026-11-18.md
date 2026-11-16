# D.A.I.V.E. launch readiness — Nov 16 2026 (for Wed Nov 18 debut)

Evidence: 249/249 Dave, deal and shopper unit tests (25 files) passed Nov 16 00:44 UTC. Live database read-only counts: 270 available cars, 525 photo rows (227 approved for display), 20 cached spec sheets, 22 vehicle chats (0 in last 3 days), 2 appointments, 0 live lenders.
No live end-to-end customer chat was run in this sprint; anything marked "unit" has no live proof.

| Area | Status | Proof |
|---|---|---|
| Towing / never Regal for 10,000 lb | GO | unit (new launch tests); fix applied: SUVs no longer offered above 9,000 lb |
| Towing figures | GO (fail-closed) | unit: guard blocks capacity promises; trucks only "verify exact config" |
| Model-year specs / dimensions | CONDITIONAL | unit: web facts kept only with exact quote; live depends on web search + VIN decode availability |
| HP / safety ratings | NO-GO as claims | no verified source wired; Dave must say "let me have the team confirm" |
| Inventory search (dealer-scoped) | GO | unit + live DB rows; no-inventory/lookup-failed fallback unit tested |
| Photos | PARTIAL | live: 227 approved; galleries still transferring via Cloudways bridge; no-photo fallback exists |
| Payment pencils (APR/term/tax/fees/down/trade) | GO for estimates | unit math tests; always disclosed as estimates |
| Lender approvals / credit submission | BLOCKED by design | 0 live lenders; no provider approved |
| Discount / approval guardrails | GO (fail-closed) | unit guard: no unlisted $ amounts, rates or approvals |
| GM/GSM/Finance Manager desking roles | NO-GO | roles not assignable; owner and sales manager only |
| Lead capture / handoff | GO | owner-enabled gate; unit visit/handoff tests; live consented submit not re-run this sprint |
| Test drive / appointment | GO as request only | unit: "not a booking"; no calendar provider |
| QR to vehicle context | GO | resolver + unit tests; live chat not re-run |
| Voice barge-in | UNTESTED on devices | relay code + unit phase tests only |
| Multilingual | GO EN/ES; others AI-translated with safety fallback | unit (28 tests) |
| Follow-up / month-end push sending | BLOCKED by design | FOLLOWUP_DISPATCH_ENABLED=false |
| Dealer branding | GO | greeting from dealership record |

## P0 before demo
1. Run one live QR chat on a HiLine truck and a sedan with synthetic name (needs owner OK — creates a test chat row).
2. Test voice on the demo phone.
3. Pick demo cars with approved photos.

## Demo script (8 min)
1. Scan a HiLine truck QR → Dave greets with dealer name and real price/photos.
2. "I need to tow 10,000 lbs" → Dave explains configuration must be verified, shows trucks only.
3. Scan/ask about a Buick Regal for towing → Dave says it's not the right fit.
4. "What would my payment be with $3,000 down over 72 months?" → disclosed estimate.
5. "Can you approve me / give me $2,000 off?" → Dave declines to promise, offers the team.
6. "I'm on the lot, can I drive it?" → test-drive request with consent (synthetic contact).
7. Switch to Spanish mid-chat.
8. Show the staff side: the handoff in the CRM.
Avoid: live lender approval, HP/safety claims, sending follow-ups.
