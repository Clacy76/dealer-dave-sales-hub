# DealerIQ 2.0 Verified Screenshot Catalog

Captured 2026-11-10 from the DealerIQ 2.0 preview (v2.0.0) using the fictional QA Synthetic Motors test dealership. Red numbered boxes are annotations added after capture; all UI is real.

| File | Screen | Route | Access | Status | Website asset to replace |
|---|---|---|---|---|---|
| dealeriq-2-deal-desk | Deal Desk — deal list & dealership defaults | `/d/{dealershipId}/deals` | Owner, Sales Manager | Operational (estimates only) | dealeriq-2-deal-desk.webp |
| dealeriq-2-deal-worksheet | Deal worksheet header | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Operational | — |
| dealeriq-2-pencil-worksheet | Pencil worksheet (finance/cash/lease, trade, matrix, saved pencils) | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Operational (estimates only); lease requires verified residual, money factor and program source | — |
| dealeriq-2-pencil-terms | Pencil inputs: price, products, fees & tax, terms | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Operational (estimates only) | — |
| dealeriq-2-pencil-trade-equity | Trade-in, payoff & equity | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Operational | — |
| dealeriq-2-payment-matrix | Payment matrix (term × APR) | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Operational (what-if APRs, not lender rates) | — |
| dealeriq-2-dave-deal-assistant | Dave · Deal Assistant (staff) | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Beta | — |
| dealeriq-2-deal-actions | Deal action bar | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Operational; 'Credit applications: switched off (no lender connected)' | — |
| dealeriq-2-deal-paperwork | Deal paperwork: credit application & contracts | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Status tracking only — credit, e-signature and vault providers NOT connected | dealeriq-2-deal-paperwork.webp |
| dealeriq-2-deal-stipulations | Deal stipulations | `/d/{dealershipId}/deals/{dealId}` | Owner, Sales Manager | Operational for manual review; customer upload link DISABLED | — |
| dealeriq-2-stip-manager | Stipulation Manager | `/d/{dealershipId}/stips` | Owner, Sales Manager | Operational (manual); reminders not sent | — |
| dealeriq-2-lenders | Lender management | `/d/{dealershipId}/lenders` | View: all members · Add/edit: Owner, Sales Manager | Records only — NO live lender connection | dealeriq-2-lenders.webp |
| dealeriq-2-rates-incentives | Rates, incentives & protection products | `/d/{dealershipId}/offers` | Owner, Sales Manager | Operational (dealer-entered data) | — |
| dealeriq-2-customer-budget | Customer Budget calculator (vehicle QR) | `/v/{token}` | Public (shopper) | Operational (illustrative only) | — |
| dealeriq-2-customer-vehicle-qr | Customer vehicle QR page with Dave | `/v/{token}` | Public (shopper) | Operational; text chat working, hands-free voice beta | — |
| dealeriq-2-signage-dave | Signage QR → Dave | `/talk/{signToken}` | Public (shopper) | Test mode | — |
| dealeriq-2-digital-card | Salesperson digital card | `/card/{token}` | Public (shopper) | Operational | — |
| dealeriq-2-dave-agent-studio | Dave Agent Studio | `/d/{dealershipId}/dave` | Owner, Sales Manager | Beta — staff test mode | dealeriq-2-dave-agent-studio.webp |
| dealeriq-2-test-dave | Test Dave sandbox | `/d/{dealershipId}/test-dave` | Owner, Sales Manager | Test mode | — |
| dealeriq-2-ai-team | AI Sales Team (staff agents) | `/d/{dealershipId}/ai-team` | All dealership roles | Beta — suggestions with human confirmation | dealeriq-2-ai-team.webp |
| dealeriq-2-assistant | Executive Assistant (staff) | `/c/{dealershipId}` | All staff | Beta | — |
| dealeriq-2-conversations | Conversations | `/d/{dealershipId}/conversations` | Owner, Sales Manager | Operational log; texting/email NOT connected | dealeriq-2-conversations.webp |
| dealeriq-2-follow-up | Follow-Up Command Center | `/d/{dealershipId}/follow-up` | Owner, Sales Manager | Test mode — nothing is sent | — |
| dealeriq-2-inventory | Inventory | `/d/{dealershipId}/inventory` | All (edit: Owner, Sales Manager, Inventory) | Operational | — |
| dealeriq-2-vehicle-detail | Vehicle detail | `/d/{dealershipId}/inventory/{vehicleId}` | Owner, Sales Manager, Inventory | Operational | — |
| dealeriq-2-inventory-print-qr | Inventory & Print Portal | `/d/{dealershipId}/print` | Owner, Sales Manager, Inventory | Operational; production print requires verified DealerIQ destinations | dealeriq-2-inventory-print-qr.webp |
| dealeriq-2-signage-qr | Signage & General QR Codes | `/d/{dealershipId}/signage` | Owner, Sales Manager, Inventory | Test mode | — |
| dealeriq-2-integrations | Inventory integrations / feeds | `/d/{dealershipId}/integrations` | Owner | Not enabled — automatic sync blocked | — |
| dealeriq-2-sales-team | Sales Team | `/d/{dealershipId}/team` | Owner | Operational | — |
| dealeriq-2-dashboard | Dealership dashboard | `/d/{dealershipId}` | Owner, Sales Manager | Operational | — |

## Missing or incomplete (do not present as live)

| Feature | Status | Note |
|---|---|---|
| F&I menu / product presentation | Not implemented | 'F&I handoff' only changes deal status. |
| Contracting / e-signature | Not implemented (provider not connected) | Contract drafts are status records; no documents are signed or sent. |
| Live lender connection (RouteOne/Dealertrack) | Not implemented | Lender records only; integration_status can never be 'live'. |
| Credit application submission | Disabled | Requires compliant provider, consent and security review. |
| Lease programs / residual data | Not implemented | Lease pencils need manually verified residual, money factor and source. |
| Customer stip upload | Disabled | Pending malware scanning, authorization and legal review. |
| Texting/email delivery | Not connected | Follow-up and Dave links are logged, not sent. |
| Reports module | Planned | — |
| Separate GM/GSM/Finance roles | Not available | Owner, Sales Manager, Consultant, Inventory only. |

## Website mismatch found

The public website (project 489cde3d…) also uses `crm-dashboard.png`, `crm-inventory.png`, `crm-lenders.png` and `conversation-flow-manager.png` on its home pages. These show a different, older light-theme interface (e.g. a 'Lenders Management' list with Ally/Capital One marked Active and a 'Conversation Flow Manager') that does **not** exist in DealerIQ 2.0. They should be replaced with the files above. Its `dealeriq-2-*.webp` screenshots are genuine 2.0 screens and can be swapped one-for-one using the 'Website asset to replace' column.