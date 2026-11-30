# Vehicle QR Sticker — November 30, 2026

## Implemented
- Built-in **Vehicle QR Sticker** is the default in Inventory & Print, with the existing Avery 94215 stock initially selected; other existing stock/sheet controls remain available.
- Inventory **Generate QR → Print sticker** carries the selected vehicle into the same portal. Inventory and Signage also expose a Vehicle QR stickers link for batch selection.
- Automatic vehicle title, approved inventory photograph, exact verified destination and dealership branding. Only the confirmed Hiline tenant displays **Highline Motors** on this preset; account records remain unchanged. Highline has no dealership logo configured, so its name is printed. Existing DealerIQ artwork appears alongside the explicit Powered by DealerIQ footer.
- White base, blue rounded frame, centered black/white QR with four-module quiet zone, blue scanner corners, title and rounded CTA; missing or unreadable photos leave a clean white layout. Tiny address-label stock uses a compact photo-free arrangement.
- Existing advanced designs, studio, addendums, general signage, saved snapshots and physical-print confirmation remain available. Individual-label proof now matches individual-label PDF/printing rather than displaying a Letter proof.
- Existing database authorization and create_print_job remain mandatory. First output saves an immutable built-in version through the normal manager-authorized template insert, without opening the builder; subsequent outputs reuse matching saved art. No migrations or permission changes.

## Exact editor path
`/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print`

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/print

## Actual verification
- Curtis's verified owner session opened the real Highline inventory, searched stock 010244, opened Generate QR and followed Print sticker: selected Audi A7 appeared in the normal portal.
- Downloaded real single-vehicle and two-vehicle production PDFs through the UI and read their embedded images back. Single and batch sheet pages measure **215.9 × 279.4 mm**; two individual-label pages measure **101.6 × 50.8 mm**.
- Decoded exported images, not a copied reference QR: Audi A7 stock 010244 → `https://newlook.dealeriq.co/v/6e2fb5975c984ddc`; Audi A8 stock 004189 → `https://newlook.dealeriq.co/v/6c9507f52f2a4376`. Read-only inventory/mapping queries confirmed both belong to the Highline tenant and match those permanent tokens.
- Both print windows contained only sticker images, with zero-margin Letter or explicit label-sized page rules. Browser print invocation was observed with the physical dialog stubbed; paper printing was not performed or confirmed.
- Approved photos and final footer inspected in actual exported PDF images. No-photo fixture inspected using the same renderer without modifying a vehicle. Phone portal at 390 × 844 had no horizontal page overflow. No page errors in the print verification.
- **80 tests passed across 13 print test files**, including all existing sheet sizes, QR size/geometry, brand isolation, built-in tamper detection and preservation of destination blockers.
- Latest automatic build/typecheck entry: **build OK**, 20:08:23 UTC. Git whitespace check passed.

## Persistence and limitations
- Verification used the shared existing backend through Curtis's authorized UI: **five immutable built-in template versions and six print jobs** were created. Some early checks produced duplicate versions before canonical JSON comparison was corrected. They remain intact as historical evidence. Output events were generated/requested only; no batch was marked physically printed. Inventory, customer records, visibility, QR mappings and roles were not changed.
- Owner access **ASSIGNED** via Curtis's existing authorized session; no new grants. Existing print/template database controls retained; no new administrator controls were requested.
- A nonmanager printer can reuse an existing matching published built-in version, but a manager must perform the first output for a new built-in size/branding combination because existing template-insert permissions are deliberately unchanged.
- Unverified or missing mappings still block production printing; no token-only approval bypass. Other dealerships without configured mappings still require their existing connection setup.
- Physical HP/Epson/M220 output, driver scaling and phone-camera scanning remain unverified. A 101.6 mm label is wider than M220 capacity; the existing warning remains. No chat session or paid AI call was started by QR decoding.
- **Application changes are unpublished.** No checkout, billing, domain, production publication or customer messages.