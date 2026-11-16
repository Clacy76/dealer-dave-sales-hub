# D.A.I.V.E. Wednesday Nov 18 debut — sales-consultant scope (checked Nov 16 00:45 UTC)
Finance, credit, lenders, F&I, contracting, e-sign and campaigns are DEFERRED and should not be shown.

## Live store records (read-only)
| Store | Record | Available cars | Approved photos | Staff |
|---|---|---|---|---|
| Hiline Motors | yes | 244 | 226 | 3 |
| Claycooley Sherman | yes | 1 | 0 | 1 |
| Volkswagen of Richardson | **MISSING** | — | — | — |

## Synthetic live test (QA Synthetic Motors only, fake phone/email)
1. QR start → greeting "Hi, welcome to QA Synthetic Motors (test data). I'm Dave." with 2024 Ford Fusion SE attached — PASS
2. Submit "on the lot, keys/test drive" + trade text with consent → lead + conversation with the car attached — PASS
3. Staff alerts created immediately: "New unassigned lead", "Dave started a conversation", "Handoff requested" — PASS
No SMS/email sent. Rows are labeled [TEST] on the test-only dealership.

## GO / NO-GO
| Step | Status |
|---|---|
| QR greeting with correct store + car | GO (proven live, synthetic store) |
| Natural chat, needs memory, 10,000-lb → truck only, never Regal | GO (unit tests, 249 pass) |
| Specs/dimensions | PARTIAL — only when VIN decode/verified source confirms; HP/safety ratings say "can't confirm" |
| Keys / test-drive request + staff alert | GO — creates request + alert; no physical key dispatch claimed |
| Trade-in capture (text in chat; guided photo walkaround in Trade-In Camera) | GO — no valuation given |
| Handoff with context + consent | GO (proven live) |
| Voice with interruption | UNTESTED on a real phone |
| VW Richardson branding/inventory/photos | **NO-GO** — no dealership record, no feed |
| Clay Cooley inventory/photos | **NO-GO** — 1 car, 0 photos |

## Blockers needing owner action
1. Create the Volkswagen of Richardson dealership and add signed vAuto/feed permission + file; then import (owner approval).
2. Clay Cooley Sherman feed and photos; same steps.
3. Logos/brand colors for both stores.
4. One voice test on the demo phone.
Fallback: demo with the Hiline Motors inventory (real cars and photos), describing VW/Clay Cooley as next onboarding.
