# Hiline D.A.I.V.E. vehicle-link diagnosis and fix plan

## Which system serves the link (verified)
- `https://newlook.dealeriq.co/v/6eac590ea25f4f1f` is this project's custom domain, and the page is `src/routes/v.$token.tsx`. It is the new platform, not legacy DealerIQ. Text chat goes through `src/lib/dave/vehicle-chat.functions.ts`. Voice goes through `src/lib/dave/live-relay.server.ts`. Both look up cars with `shoppingInventory` in `shopping.server.ts`.

## Current Hiline inventory (read-only query, verified)
- 245 cars in total. 244 are available and set to show to customers.
- The 2019 BMW M2 Competition is available, shown to customers, and has 1 approved photo.
- There are 8 pickups (body style "Pickup"). 6 are still in stock: 2025 Silverado 1500 ZR2, 2019 F-350 DRW XL, 2020 Sierra 1500 AT4 (two), 2022 Ram 1500 TRX and 2024 Tacoma TRD Sport. The 2013 Avalanche and 2018 F-150 are marked missing from the feed.

## Root causes
1. **Photo missing (verified, already fixed today):** no Hiline cars were set to show to customers. The photo lookup and the inventory search both skip hidden cars. I switched all 244 to visible earlier today and the live page then showed the M2 photo. *Assumption:* your test happened before that change. Not checked yet: new cars from daily imports may start out hidden again.
2. **"No trucks" (verified in code):** in `shopping.ts`, saying "tow" anywhere in the chat sets a tow-required filter (`towRequired = true`). That filter stays on for the rest of the chat, because filters are rebuilt from every message. `filterShoppingInventory` then keeps only cars with `towingVerified === true`, but `shopping.server.ts` always sets `towingVerified: false`. So once towing comes up, the car list is always empty and Dave says the store has no trucks. The same problem hits text and voice. Before today's visibility change, the list was also empty because of the hidden-car filter.
3. **Kept pushing the M2 (verified in code, partly inferred):** with an empty car list, Dave's only context is the scanned car. `needs.ts` `vehicleFit` correctly marks the M2 as a mismatch for 10,000 lb. But the prompt gets no other candidates and no rule to say "this car can't do that; here are trucks to verify", so the AI keeps talking about the M2. I have not looked at the actual chat record yet.
4. Truck wording is not the problem: "Pickup" matches the truck word list, and the search pages through up to 5,000 cars. There is no limit or cut-off problem for 245 cars.

## Fix
- **Tow filter:** treat "tow" as "show trucks, with towing to be confirmed" rather than "only cars with confirmed towing". Keep showing pickups (and capable SUVs below 9,000 lb), marked as needing towing confirmation for the exact truck. Keep the rule that Dave never promises a towing number (`guardReply` / `vehicle-chat-guard.ts`).
- **Clear answer about the store:** pass a store-level summary (count of in-stock trucks, SUVs and so on) to both text and voice. Then Dave can never claim "none" when the count is above zero. Add a prompt rule: if the store has the body style but SHOPPING is empty, say a filter is narrowing it and ask, instead of saying none.
- **Move off the scanned car:** when NEEDS marks the scanned car as a mismatch, the shared sales prompt (`sales-brain.ts`) must say in one line that it isn't a fit for that job, then offer the truck candidates.
- **New imports start hidden:** look at the import/visibility default for Hiline and suggest a dealer-level "show new cars to customers" setting, with your approval. No data change without approval.

## Tests
- `shopping.test.ts`: messages "I need to tow 10,000 pounds" then "do you have trucks" on a fixture with Hiline-like pickups should return 6 trucks, all marked towing "verify".
- `needs.test.ts`: M2 coupe with 10,000 lb is a mismatch; F-350 is "verify".
- Store-summary test: truck count above zero is never sent as zero when filters remove every car.
- Guard test: replies saying "we have no trucks" are rejected when the summary shows trucks; towing-capacity promises are still blocked.
- Manual: the live M2 link (text and voice) asked "tow 10,000 lb" and then "any trucks?" should name real Hiline pickups.

## Not changed
No edits, no publishing and no data changes until you approve.
