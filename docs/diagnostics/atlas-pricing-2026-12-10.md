# Atlas retail pricing repair — December 10, 2026

## Rule
D.A.I.V.E. must quote the current approved price for the exact selected dealership vehicle, rather than say it is unknown when that approved saved price exists. Missing prices, fees, rates and payments must never be invented or borrowed from a different vehicle.

## Cause and live evidence
- The screenshot's original vehicle chat (22:17 UTC) resolves to Atlas stock RC507246, permanent token `426e109f620e48bf`, with saved price **$31,665** and `public_visible=false`.
- Its native Richardson destination is verified and matches the existing owner-approved print connection. Availability and printed access intentionally differ from broad customer-display approval.
- Both customer details and D.A.I.V.E. facts stripped retail price using broad customer-display approval. A direct retail question then reached the model rather than a deterministic retail answer.
- Another same-year/same-trim Atlas genuinely has no price. Matching by title would therefore be unsafe.

## Checked places and behavior
| Place | Code read / result |
| --- | --- |
| Public `/v/$token` details (`vehicle-public.functions.ts`) | Repaired: exact server-verified printed-link retail approval, shared with facts. Private uploaded photos and MSRP checks remain unchanged. |
| Vehicle text (`vehicle-chat.functions.ts`) | Existing fresh facts read and chat admission retained; shared guidance now answers retail deterministically before discovery and paid AI. Actual signed-in browser flow passed. |
| Vehicle voice delegation (`live-relay.server.ts`) | Existing fresh selected facts read and shared guidance retained; identical exact retail answer verified through actual handler fixtures. Audible/provider hardware not exercised. |
| Selected original vehicle in shopping (`shopping.server.ts`) | Already reads `qrVehicleFacts` when absent from public inventory; benefits from repaired facts. Alternative discovery retains separate customer-display rules; no visibility setting or inventory is changed. |
| Showroom / website chat (`qr.functions.ts`) | Repaired deterministic selected retail answer using already-authorized shopping result; turn admission, current-request save and idempotency retained. Handler fixture passed; actual website session not exercised. |
| Salesperson customer card (`shopping.functions.ts`) | Repaired deterministic selected retail answer using already-authorized shopping result. Handler fixture passed; actual card session not exercised. |
| Shopping payment scenarios (`shopping.ts`) | Already use pure math and explicit assumptions; no lender eligibility inferred. Existing tests passed. Not a complete live financing quote. |
| Staff deal assistant (`deals/dave.functions.ts`) | Reads current active dealer programs/products and latest saved pencil under caller access; approved deals remain untouched, rates checked by `rateProgramFor`, payment computed by canonical math. Read, not executed in this task. |
| Staff dock (`agents/assistant.functions.ts`) | Selected vehicle price re-read under caller access and dealer comparison. Read only; not exercised. |
| Staff sandbox (`dave/agent.functions.ts`, `road.ts`) | Sandbox mode deliberately uses customer-public facts; not the public printed-link flow. Read; example data/settings unchanged. |
| Personal shopping (`consumer/shopping.functions.ts`) | Uses shopper-confirmed supplied sticker facts, not live dealership data. Read; no dealer connection invented. |
| Internal DealerIQ sales card (`sales/card.ts`) | Product pricing / demo-car rules are independent of dealer inventory; read, unchanged. |
| DB `vehicle_chat_get`, `vehicle_chat_start` | Existing secret/session and dealer-deletion checks; no pricing projection to repair. Definitions read; no migrations. |
| DB `dave_qr_inventory`, `dave_qr_inventory_legacy` | Existing account-bound authorization and customer-display/freshness inventory scope retained. Do not silently widen discovery to non-public vehicles. Definitions read, unchanged. |
| Background imports / feed pricing | No new sync or publishing performed; answer uses current saved approved price, not a claim that upstream feeds are live. |
| Saved conversation review | Existing customer transcript preserved, including the original incorrect reply. New test chat reads back $31,665. |

## Verification
- **116 tests passed** across 12 targeted files; automatic build **OK**.
- A verified disposable shopper opened the exact Atlas QR, entered a name, started Text chat, asked the screenshot's exact question and received **$31,665**. Vehicle card displayed the same price. Screenshot inspected.
- New test-chat ID `c8abf0b6-180a-4b1a-86b0-9e81b6afaf2a` read back through the database with the exact answer; no lead/follow-up was submitted. Original chat `59f7e22e-998c-46cb-9c4d-bfefd9aa5b98` remained unchanged.
- No vehicle, ownership grant, membership, public-visibility setting, provider, inventory example, or settled conversation was modified. No provider charges or emails intentionally invoked; retail answer bypasses model calls.
- Existing owner access remains unchanged; no owner-assignment operation performed in this task.

## Limits and deployment
- Not published. Preview correction is not a production deployment.
- Shopper-facing complete OTD fees, dealer-protection products and finance programs are not newly exposed: they need their own approved customer-safe read/eligibility contract; staff knowledge alone does not authorize publishing private dealer terms.
- General discovery still requires customer-display approval. Missing vehicle prices remain unknown; no price is borrowed from another Atlas.
- Production reference: https://newlook.dealeriq.co/v/426e109f620e48bf
- Preview reference: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/v/426e109f620e48bf