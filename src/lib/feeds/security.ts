/** Syntax check only; this does not authorize a network request or resolve DNS. */
export function safeFeedUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local") || !h.includes(".")) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.startsWith("[")) return null; // IP literals not allowed
  return u;
}

/** Exact approved domains only, default deny. Subdomains require separate approval. */
export function approvedFeedUrl(raw: string, approvedHosts: readonly string[] = []): URL | null {
  const url = safeFeedUrl(raw);
  if (!url) return null;
  const approved = approvedHosts.some((host) => {
    const entry = safeFeedUrl(`https://${host}`);
    return entry?.host === host.toLowerCase() && url.hostname === entry.hostname;
  });
  return approved ? url : null;
}

/** No direct fetch even after hostname approval: runtime cannot pin/check resolved IPs.
 * A vetted egress service must enforce DNS + connected-IP checks for every connection.
 */
export async function fetchApprovedFeed(raw: string, approvedHosts: readonly string[], _headers: Record<string, string>): Promise<Response> {
  if (!approvedFeedUrl(raw, approvedHosts)) throw new Error("Feed domain is not approved; outbound request blocked");
  throw new Error("Feed network egress is not configured; direct fetch blocked to prevent DNS rebinding");
}

export const WEBHOOK_TOLERANCE_SECONDS = 300;

/** Signature = hex HMAC-SHA256 of `${timestamp}.${rawBody}` with the per-source secret. */
export async function webhookSignature(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function verifyWebhook(secret: string, headers: { timestamp: string | null; signature: string | null; delivery: string | null }, body: string, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string | null> {
  const { timestamp, signature, delivery } = headers;
  if (!timestamp || !signature || !delivery) return "Missing signature, timestamp or delivery id headers";
  if (!/^\d{9,11}$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return "Timestamp outside the 5-minute window";
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(delivery)) return "Invalid delivery id";
  const expected = await webhookSignature(secret, timestamp, body);
  return constantTimeEqual(expected, signature.replace(/^sha256=/, "").toLowerCase()) ? null : "Invalid signature";
}

/** Retry backoff after consecutive failures: 15m, 30m, 1h, 2h … capped at 24h. */
export const backoffMinutes = (failures: number, base: number) => Math.min(24 * 60, Math.max(base, 15 * 2 ** Math.max(0, failures - 1)));
export const PAUSE_AFTER_FAILURES = 5;
