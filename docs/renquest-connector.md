# Renquest Command Center connector — DealerIQ 2.0 (Nov 9 2026)
Hub: Renquest parent project 9752d27d-1425-4094-89ee-6e1745639320. Status: NOT CONNECTED (secrets missing). Owner mrlacystoyotas@gmail.com: ASSIGNED (unchanged).
Routes: POST /api/public/renquest/capabilities | /access | /status ; owner UI /super-admin/renquest (nav "Command Center").
Roles: admin+all→platform_admin (never owner); manager+<dealership uuid>→sales_manager; viewer/others rejected. SSO: false.
Checks: HMAC both directions, ±5 min ts, DB nonce claim, audience = request origin (+RENQUEST_AUDIENCE), expiry, actor aal2, handshake required for current key, online access introspection with exact match (10 s, fail closed), idempotent by request_id, owner/last-admin guard, audit in renquest_connector_events.
Revocation takes effect at next RLS check (roles read live); existing sessions are not force-ended.
Verified: tsgo clean; vitest 65 files / 393 tests; 13 simulated protocol tests; browser load of settings page; unsigned status → 503 not_configured.
Not verified: scripts/sql/renquest-apply-access.test.sql (sandbox DB login lacks access to auth/user_roles; run in an isolated database). No real handshake/grant.
Remaining setup: create the connection in the hub; add RENQUEST_KEY_ID, RENQUEST_KEY_SECRET, RENQUEST_HUB secrets; Verify credential; run handshake from hub.
