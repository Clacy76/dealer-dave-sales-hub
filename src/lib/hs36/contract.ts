// Mirrors HarborShield 360's signed partner contract (read-only inspection of project e525c3b1, src/lib/renquest/partner-auth.server.ts):
// signature = hex(HMAC-SHA256(secret, `${ts}.${METHOD}.${pathWithQuery}.${rawBody}`)), headers x-renquest-partner/-timestamp/-signature/-tenant.
// HarborShield currently registers only stormbuddy/koreklient/tradebuddy as partners; DealerIQ must be added there before any call succeeds.
const enc = new TextEncoder();
export async function signPayload(secret: string, payload: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payload)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function partnerHeaders(o: { slug: string; secret: string; tenant: string; method: string; pathWithQuery: string; body: string; now?: number }) {
  const ts = String(o.now ?? Date.now());
  return {
    "content-type": "application/json",
    "x-renquest-partner": o.slug, "x-renquest-timestamp": ts, "x-renquest-tenant": o.tenant.toLowerCase(),
    "x-renquest-signature": await signPayload(o.secret, `${ts}.${o.method.toUpperCase()}.${o.pathWithQuery}.${o.body}`),
  };
}
/** What may be sent to HarborShield after the customer accepts. Never deal, credit, insurance or payment data. */
export function invitePayload(i: { dealershipId: string; customerId: string; email: string | null; firstName: string; lastName: string | null }) {
  if (!i.email) return null;
  return { external_customer_id: `${i.dealershipId}:${i.customerId}`, email: i.email, name: [i.firstName, i.lastName].filter(Boolean).join(" ").slice(0, 120) };
}
export const HS36_URL = "https://www.harborshield360.com/";
export const MARKETPLACE_URL = "https://dealeriq-marketplace.lovable.app";
