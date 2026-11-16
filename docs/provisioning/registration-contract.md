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
