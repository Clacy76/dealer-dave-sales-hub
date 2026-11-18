# Registration → DealerIQ Platform provisioning contract (v1)

Receiver: DealerIQ Platform. Sender: DealerIQ website (project 489cde3d…). Sender must call only after its own agreement is confirmed.

## Endpoint
`POST https://newlook.dealeriq.co/api/public/provisioning/registration` (preview: `https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/api/public/provisioning/registration`, live only after publish). Max body 16 KB, `Content-Type: application/json`.

## Signing (HMAC-SHA256, shared secret `DIQ_PROVISIONING_SECRET`, ≥32 chars, same value in both projects)
Headers:
- `X-DIQ-Timestamp`: Unix seconds (10 digits), within ±300 s of receiver clock.
- `X-DIQ-Nonce`: 32 lowercase hex chars, fresh per request (single use, 15 min memory).
- `X-DIQ-Signature`: `v1=` + lowercase hex HMAC-SHA256(secret, canonical).

Canonical string (UTF-8, `\n` separators, no trailing newline):
```text
v1
<timestamp>
<nonce>
POST
/api/public/provisioning/registration
<sha256 lowercase hex of the exact raw body bytes>
```
Sign the exact bytes you send. Retries must use a new nonce/timestamp but the same `source_agreement_id`.

## Request body
```json
{
  "version": 1,
  "source_agreement_id": "agr_123",              // [A-Za-z0-9_.:-]{1,128}; idempotency key
  "owner": { "email": "owner@dealer.com", "name": "Optional Name" },
  "dealership": {
    "name": "Example Motors",                     // 2–120 chars
    "dealer_type": "independent|franchise|group_store",
    "phone": "214-555-0100",
    "website": "https://example.com",             // https only
    "timezone": "America/Chicago",                // US zones listed in protocol.ts
    "location": { "name": "Main Store", "address": "1 Main St", "city": "Dallas", "state": "TX", "postal": "75001" }
  }
}
```
Unknown fields are rejected. Only `version`, `source_agreement_id`, `owner.email`, `dealership.name` are required.

## Responses (JSON, `Cache-Control: no-store`)
200:
```json
{ "ok": true, "source_agreement_id": "agr_123", "provisioning_id": "uuid",
  "status": "provisioned|review_required|mapped|dismissed", "replay": false,
  "dealership_id": "uuid|null", "owner_claimed": false,
  "claim_url": "https://newlook.dealeriq.co/invite/<token>|null", "claim_expires_at": "ISO|null" }
```
- `provisioned`: new dealership + first location created; `claim_url` is a 14-day single-use owner invitation bound to `owner.email`. Sender emails it (receiver sends nothing).
- `review_required`: name or website host matches an existing active dealership; nothing created. A platform admin links, creates new, or dismisses in Super Admin → Registrations. Re-send the same agreement later to pick up the result.
- `replay: true`: same agreement already processed; same dealership returned. An expired unclaimed invite is replaced; once claimed, `claim_url` is null and `owner_claimed` true.
Errors: 401 `missing_signature|malformed_signature|expired|bad_signature`; 409 `replay` (nonce reused) or `agreement_conflict` (same agreement, different owner email); 413 `body_too_large`; 400 `invalid_json`; 422 `invalid_request` (+`fields`) ; 500 `provisioning_failed` (nothing saved; safe to retry); 503 `not_configured`.

## Ownership
Ownership is granted only when someone signed in with a verified email equal to `owner.email` opens the claim link and accepts. Then they land on `/d/<dealership_id>`; later sign-ins go straight to that dashboard.

## November 18 receiver read-only diagnosis
- Production endpoint is deployed and responds 503 `not_configured`. `DIQ_PROVISIONING_SECRET` is absent from the Platform secret listing. No registration_provisioning rows exist. No successful sender delivery or Volkswagen owner assignment is proven.
- Installed `provision_registration` includes the `_exists := found` idempotency repair. Installed `accept_invitation` checks signed-in identity, exact email and verified email for registration invitations. No schema changes are needed for this contract.
- Configure the SAME strong shared value (at least 32 characters) in both projects' Project Settings → Secrets as `DIQ_PROVISIONING_SECRET`; create it with a password manager, not an app-only generated secret. Never put it in website/browser code. Publish only after authorized review to make production configuration current.
- Sender must POST the exact v1 body above after its confirmed agreement/payment, retain the source agreement ID for retries, inspect status rather than treating HTTP 200 as claimed ownership, and send/open the returned `claim_url`. A plain `/app?setup=1` prefill URL is not provisioning and cannot grant membership. Login credentials alone also do not grant a store owner role.
- Existing name/host matches require authorized registration review, not duplicate creation or automatic merging. The receiver sends no account/customer emails.
- Preview-origin external probe returned hosting 401; localhost receiver probe is the app-level preview check. Production successful signed end-to-end delivery remains blocked by shared configuration and sender validation.
