# Richardson printed vehicle QR availability

## Rule
An available Richardson CSV vehicle with its exact approved permanent printed QR must not be called unavailable or have chat disabled merely because customer-display approval is off. Sold, missing or deleted-dealer vehicles stay unavailable; pricing, private-photo approval and other dealerships' permissions remain separate.

## Evidenced cause
The native branch of the installed `resolve_vehicle_qr` returns `status = available AND public_visible`. Richardson's approved CSV print contract intentionally permits available vehicles without `public_visible`. `/v/$token` ANDed this false result with public details, and `VehicleQrShowcase` disabled chat on that value. The photographed Audi (`ad70c220e9f44e09`) is available, not missing, and has customer display off.

The verified welcome screen also claimed secure setup was pending when the only missing input was the shopper's name. Its admission check was correct; its message was not.

## Checked paths and outcome
| Place read | Rule outcome |
| --- | --- |
| `resolve.functions.ts`; installed `resolve_vehicle_qr` and `resolve_vehicle_qr_core` | Corrected at the existing server entry, after the public resolver finds the vehicle. Richardson-only override requires exact vehicle/token/tenant, verified canonical destination and native connection. Other dealers and external redirects retain existing decisions. No schema changes. |
| `/v/$token`, `CustomerVehicleScreen`, `VehicleQrShowcase` | Their availability propagation/chat-ready checks are valid once the resolver supplies the correct value; no UI bypass added. |
| `QrShopperEntry`, `qrShopperIdentity`, `qr-entry.ts` and `qr-entry.server.ts` | Verified email and readiness still required. Missing-name prompt corrected; no email resend or role grant. Sign readiness stays separately gated. |
| `vehicle-public.functions.ts`, `vehicle-public.ts`, `vehicle-facts.server.ts` | Details and text/live facts now consistently exclude missing stock. Facts also reject deleted dealerships. Prices and uploaded-photo approval unchanged. |
| `PublicVehicleChat`, `vehicle-chat.functions.ts`; installed `vehicle_chat_start`, `vehicle_chat_start_core`, `vehicle_chat_get`, `vehicle_chat_append`, `vehicle_chat_submit` | Start already checks actual status/missing stock rather than customer-display approval. Text turns now also reject unavailable facts. Expiry, limits, hashed secrets and explicit submission consent unchanged. No customer submission tested. |
| `shopping.server.ts` | Original scanned vehicle authorization checks available/not missing. Alternative inventory deliberately still requires customer-display approval; zero public alternatives does not mean the scanned vehicle is sold. No broader inventory publishing. |
| `live-relay.server.ts`, `voice-tts.functions.ts` | Live selection uses the shared facts and rejects unavailable stock. TTS retains verified identity, secret and paid budgets. Source read; microphone/provider calls not exercised. |
| `vehicle-intel.server.ts` | Alternative recommendations deliberately remain public-display-scoped. No changed permissions or unsupported inventory claims. |
| Import/feed/print contracts and `release-gates.ts` | CSV remains a snapshot; no live-feed activation or background scheduling change. Existing native print mapping contract reused, not replaced. No vehicle status, IDs or tokens changed. |

## Verification actually run
- 80 tests passed across 9 files: native availability, actual resolver wiring, public details, verified shopper admission, startup handlers, vehicle guidance and walkaround.
- Disposable verified shopper, actual localhost mobile flow: entered name, opened Cadillac text chat, sent `Walk me around this vehicle`, received a saved guided response with exact Cadillac title and stock number. No unavailable warning, blocked-chat message or page errors. Muted replies; deterministic guidance used, no paid AI or external email delivery.
- Exact Audi from the owner's screenshot: real mobile page shows its title, no unavailable warning, and enabled Text chat.
- Latest automatic build: OK.
- One recorded disposable chat was deleted by its captured secret hash; no customer or submitted conversations changed. An earlier unsubmitted test chat was not deleted because its returned identifier was not captured; normal expiry remains intact.

## Deployment and limits
Editor/preview changes only; not published. The live site needs publication to receive the correction. No migration, inventory mutation, customer-display change, role change, provider charge, email or customer lead submission. Physical microphone/voice and live production session were not tested. Existing platform-owner grants were not changed or re-audited.