# Open Dave to customers who scan a vehicle QR

## What the customer will experience
1. Scan any car's sticker with the phone camera. Nothing to download.
2. The vehicle page opens with photos (when the car has them), details and a "Talk to Dave" button.
3. Dave introduces himself and answers questions about that car, using only real dealer data. He never makes up prices or approvals.
4. Before saving anything, Dave asks for name, email, phone and a clear opt-in. The opt-in says Dave only follows up about the vehicles the customer asks about.
5. The customer gets an account by email sign-in link (no password to remember). Signing in lets them see their own chat transcripts later from any device.
6. The conversation shows up in the dealership as a lead, with the vehicle attached. It goes to the salesperson and managers.

## What stays off
- Automatic follow-up texts and emails (they are still paused). Staff reply by hand.
- Credit applications and live rate quotes.

## Safety work required first (from the Nov 9 review)
- Fix the known bug where a returning customer asking about a second car could get linked to their first car. Each conversation keeps its own vehicle.
- Rate limits and bot protection on the public chat and contact form.
- Customers can see only their own transcripts. Dealers see only their own leads.
- Privacy and terms stay labeled as drafts that still need legal review.

## Photos
Hiline's cars have no photos today. Option A: staff upload and approve photos. Option B: pull photos from Hiline's own website listing during scraping, matched by VIN, and show them after staff approval. I will build B into the existing scrape screen.

## Technical details
- Apply the reviewed `02-inquiry-vehicle.sql` proposal (nullable immutable conversation vehicle FK) through the migration tool. This is a schema change on the shared backend, which this approval authorizes.
- Flip `CUSTOMER_QR_SUBMISSION_ENABLED` to true. Make the public `/v/$token` start chat through `dave_qr_start` and `dave_qr_turn` for anonymous visitors, with per-IP/token throttling.
- Consumer account: Supabase magic-link sign-in. Add a `consumer_conversation_links` table (owner-only RLS) mapping auth user to their QR chats. Add a `/take-dave/transcripts` page.
- Update release-gate tests and add tests for the A→B vehicle fix, consent requirement and transcript isolation.
- No publishing. You test it on the preview link first.
