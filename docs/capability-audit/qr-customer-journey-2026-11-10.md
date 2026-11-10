# Customer QR journey audit — 2026-11-10
Test link (real Hiline vehicle, read-only): /v/918fda883e2e4e02 (2021 BMW X5 xDrive45e, stock E36545)
Automated: 21 files / 147 tests passed (dave, qr, demo, crm, followup, deals). Browser (390px mobile): live QR + invalid code, no errors, no overflow, zero POST writes.
| Step | Result |
|---|---|
| QR → correct dealer/vehicle | PASS live (dealer + title) |
| Vehicle details/price/photo/mileage | PARTIAL — public resolver exposes title only; shows "unavailable/not supplied" honestly |
| Dave text | BLOCKED live (CUSTOMER_QR_SUBMISSION_ENABLED=false); SIMULATED in demo only, rule-based |
| Dave voice / mic | NOT IMPLEMENTED on customer QR screen — not verified |
| Grounded answers / no invented price/approval | PASS (tests + demo copy) |
| Payment estimate + disclosures | PASS simulated (requires APR/down/term; taxes/fees excluded) |
| Comparison | PASS simulated (demo choices) |
| Trade-in | NOT IMPLEMENTED |
| Spanish | NOT on customer screen (languages lib tested only) |
| Lead capture / appointment / handoff / follow-up | BLOCKED live by release gates; nothing sent or saved |
| Tenant isolation | PASS by RLS + token resolver; invalid code shows not recognised |
