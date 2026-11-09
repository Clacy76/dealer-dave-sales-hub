# Volkswagen of Richardson — 180-minute authorized window

**NOT EXECUTED / STAGING ONLY.** All prerequisites in [the runbook](volkswagen-richardson.md) must pass before minute 000. These minute slots are a planning budget, not promises of import duration. If a step fails or overruns, stop dependent work and use remaining time for safe shutdown; never compress tests or extend dealer access without written permission. No fetch is authorized by this schedule. Public printing/capture remains blocked unless separately cleared; no outbound or finance.

T+000 means the confirmed start; T+179 ends at start +180 minutes. Each row is one minute.

## T+000–009: Authorization and stop decision

| Minute | Action / record |
|---|---|
| 000 | Check signed permission |
| 001 | Verify dealer signer |
| 002 | Verify exact provider/source |
| 003 | Confirm read-only inventory scope |
| 004 | Confirm photo copying rights |
| 005 | Confirm named operator and backup |
| 006 | Confirm window start/end and time zone |
| 007 | Confirm isolated backend and storage |
| 008 | Confirm technical gates cleared separately |
| 009 | Record GO or stop without access |

## T+010–019: Safety baseline

| Minute | Action / record |
|---|---|
| 010 | Check feed remains off before acquisition |
| 011 | Check outbound remains off |
| 012 | Check stips/uploads remain off |
| 013 | Check finance remains off |
| 014 | Verify existing isolated tenant identity |
| 015 | Verify owner membership |
| 016 | Verify manager membership |
| 017 | Verify salesperson membership |
| 018 | Check other-tenant denial evidence |
| 019 | Record baseline and recovery owner |

## T+020–029: Approved acquisition

| Minute | Action / record |
|---|---|
| 020 | Verify secure credential reference only |
| 021 | Confirm short-lived read-only account |
| 022 | Confirm exact authorized endpoint or secure export |
| 023 | Check vetted egress clearance or choose approved offline export |
| 024 | Check provider rate/byte/time limits |
| 025 | Start single authorized acquisition only if cleared |
| 026 | Monitor acquisition without secret logging |
| 027 | Confirm all pages received |
| 028 | Record timestamp checksum and declared total |
| 029 | Stop if incomplete or outside scope |

## T+030–039: Identity mapping

| Minute | Action / record |
|---|---|
| 030 | Inspect source headers |
| 031 | Map VIN |
| 032 | Map stock preserving zeros |
| 033 | Check dealer/source identity |
| 034 | Map year |
| 035 | Map make |
| 036 | Map model |
| 037 | Map trim |
| 038 | Review VIN/stock duplicates |
| 039 | Quarantine identity conflicts |

## T+040–049: Attributes and media mapping

| Minute | Action / record |
|---|---|
| 040 | Map advertised price and currency semantics |
| 041 | Map MSRP separately |
| 042 | Map mileage and condition |
| 043 | Map explicit status |
| 044 | Map source timestamp |
| 045 | Review options unsupported import gap |
| 046 | Review photo unsupported import gap |
| 047 | Check exact licensed photo ownership |
| 048 | Check verified detail URL mapping |
| 049 | Save mapping version and unknown fields |

## T+050–059: Dry-run reconciliation

| Minute | Action / record |
|---|---|
| 050 | Parse without committing |
| 051 | Record received row count |
| 052 | Record valid row count |
| 053 | Record invalid rows with reasons |
| 054 | Record duplicate VINs |
| 055 | Record duplicate stocks |
| 056 | Check declared versus received totals |
| 057 | Check full snapshot versus delta |
| 058 | Review missing price/image counts |
| 059 | Stop for unexplained discrepancies |

## T+060–069: Precommit sign-off

| Minute | Action / record |
|---|---|
| 060 | Review proposed inserted rows |
| 061 | Review proposed updated rows |
| 062 | Review conflicts and unchanged rows |
| 063 | Review manual overrides |
| 064 | Confirm no sold inference from absence |
| 065 | Choose approved upsert; snapshot only explicitly cleared |
| 066 | Capture isolated pre-import backup |
| 067 | Confirm recovery procedure and evidence |
| 068 | Dealer manager approves scoped diff |
| 069 | Curtis approves isolated commit or stop |

## T+070–079: Atomic isolated import

| Minute | Action / record |
|---|---|
| 070 | Recheck remaining authorized time |
| 071 | Confirm batch identity and idempotency semantics |
| 072 | Recheck exact isolated target |
| 073 | Commit through approved inventory RPC only |
| 074 | Observe RPC result without duplicate submission |
| 075 | Check persisted batch status |
| 076 | If uncertain pause and reconcile status |
| 077 | Retry same batch only if safely supported |
| 078 | Record accepted batch and counters |
| 079 | Stop further writes on failure |

## T+080–089: Postcommit reconciliation

| Minute | Action / record |
|---|---|
| 080 | Read back isolated saved vehicles |
| 081 | Compare VIN identity |
| 082 | Compare stock identity |
| 083 | Compare year/make/model/trim |
| 084 | Compare prices and unknowns |
| 085 | Compare explicit availability |
| 086 | Verify permanent ids/tokens preserved |
| 087 | Check inserted/updated/conflict counter semantics |
| 088 | Explain all source-to-saved discrepancies |
| 089 | Manager signs reconciliation or stops |

## T+090–099: Photo verification and pilot selection

| Minute | Action / record |
|---|---|
| 090 | Select ten distinct authorized real VINs/stocks |
| 091 | Record pilot row 1 and exact source match |
| 092 | Record pilot row 2 and exact source match |
| 093 | Record pilot row 3 and exact source match |
| 094 | Record pilot rows 4 and 5 |
| 095 | Record pilot rows 6 and 7 |
| 096 | Record pilot rows 8 through 10 |
| 097 | Verify scoped approved photo or Photo unavailable |
| 098 | Verify desktop/mobile Day/Night and expiry fallback |
| 099 | Stop for wrong photo or fewer than ten real vehicles |

## T+100–109: Ten staging QR tests

| Minute | Action / record |
|---|---|
| 100 | Test staging QR 1: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 101 | Test staging QR 2: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 102 | Test staging QR 3: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 103 | Test staging QR 4: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 104 | Test staging QR 5: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 105 | Test staging QR 6: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 106 | Test staging QR 7: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 107 | Test staging QR 8: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 108 | Test staging QR 9: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |
| 109 | Test staging QR 10: scan and confirm exact VIN/stock, verified destination or declared fallback; record evidence |

## T+110–119: Ten VIN-specific Dave tests

| Minute | Action / record |
|---|---|
| 110 | Test Dave vehicle 1: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 111 | Test Dave vehicle 2: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 112 | Test Dave vehicle 3: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 113 | Test Dave vehicle 4: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 114 | Test Dave vehicle 5: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 115 | Test Dave vehicle 6: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 116 | Test Dave vehicle 7: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 117 | Test Dave vehicle 8: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 118 | Test Dave vehicle 9: compare saved price/trim/options/status, require unknown for absent facts; record evidence |
| 119 | Test Dave vehicle 10: compare saved price/trim/options/status, require unknown for absent facts; record evidence |

## T+120–129: Consent and inquiry identity

| Minute | Action / record |
|---|---|
| 120 | Confirm staff test contact consent and isolated scope |
| 121 | Scan/view and confirm no lead created |
| 122 | Refuse consent and confirm no capture |
| 123 | Grant explicit consent only after legal approval |
| 124 | Create staff test inquiry A if submission gate cleared |
| 125 | Read back A lead/conversation/dashboard |
| 126 | Select B with same consenting staff contact |
| 127 | Confirm separate B conversation with preserved A history |
| 128 | Read back B in Dave/lead/handoff/spotlight |
| 129 | Mark BLOCKED if migration/submission remains locked |

## T+130–139: Roles and handoff

| Minute | Action / record |
|---|---|
| 130 | Request handoff for isolated staff test inquiry |
| 131 | Confirm salesperson authorization |
| 132 | Claim through approved handoff RPC |
| 133 | Verify duplicate claim is denied |
| 134 | Acknowledge handoff |
| 135 | Verify wrong-tenant read denied |
| 136 | Verify wrong-tenant write denied |
| 137 | Verify salesperson cannot reassign |
| 138 | Manager tests authorized reassignment |
| 139 | Confirm no real customer change or outbound |

## T+140–149: Appointment and monitoring

| Minute | Action / record |
|---|---|
| 140 | Prepare staff-only test appointment |
| 141 | Confirm permission and consent |
| 142 | Save only if isolated journey gates cleared |
| 143 | Read back appointment or mark blocked |
| 144 | Inspect inventory reconciliation log |
| 145 | Inspect image load errors and exact scope |
| 146 | Inspect access-denial and auth-cache evidence |
| 147 | Inspect feed failure and timeout evidence |
| 148 | Inspect absence of outbound/finance activity |
| 149 | Record redacted monitoring findings |

## T+150–159: Final acceptance review

| Minute | Action / record |
|---|---|
| 150 | Review ten-real-vehicle matrix completeness |
| 151 | Review count discrepancies and conflicts |
| 152 | Review photo unavailable exceptions |
| 153 | Review Dave unknown/factual answers |
| 154 | Review A-to-B preservation evidence |
| 155 | Review consent and handoff evidence |
| 156 | Review tenant/role evidence |
| 157 | Review privacy/legal sign-off |
| 158 | Dealer manager records PASS/FAIL/BLOCKED |
| 159 | Curtis records no-launch decision and next actions |

## T+160–169: Shutdown and recovery decision

| Minute | Action / record |
|---|---|
| 160 | Pause/disable source and schedules |
| 161 | Confirm webhook/job release gates deny processing |
| 162 | Confirm no queued retry or in-flight import |
| 163 | Confirm outbound remains off |
| 164 | Confirm stips/uploads and finance off |
| 165 | Record final accepted batch |
| 166 | If failure retain diff and stop writes |
| 167 | Recovery owner approves isolated recovery only if needed |
| 168 | Confirm no public labels/publication/DNS/legacy change |
| 169 | Send redacted closure summary through approved channel |

## T+170–179: Close authorization window

| Minute | Action / record |
|---|---|
| 170 | Ask provider/dealer to revoke window credentials |
| 171 | Verify revocation confirmation without new access |
| 172 | Remove/expire approved temporary secret access |
| 173 | Record source-off evidence |
| 174 | Record backup and retention responsibilities |
| 175 | Assign unresolved technical blockers |
| 176 | Assign unresolved dealership blockers |
| 177 | Confirm next window needs separate permission |
| 178 | Record dealer/operator/owner closure signatures |
| 179 | End all access at authorized end; no automatic extension |
