/** Renquest Command Center connector protocol — pure helpers (WebCrypto; runs on Workers and Node). */
import { z } from "zod";

export const MAX_SKEW_MS = 5 * 60 * 1000;
export const HUB_TIMEOUT_MS = 10_000;
export const ISSUER = "renquest-command-center";
const enc = new TextEncoder();

export function randomNonce(): string {
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  return Array.from(sig, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function signRequest(keyId: string, secret: string, rawBody: string, now = Date.now(), nonce = randomNonce()) {
  const ts = String(now);
  return { nonce, headers: { "x-rq-key": keyId, "x-rq-ts": ts, "x-rq-nonce": nonce, "x-rq-sig": await hmacHex(secret, `${ts}.${nonce}.${rawBody}`), "content-type": "application/json" } };
}

export const signResponse = (secret: string, requestNonce: string, rawReply: string) => hmacHex(secret, `resp.${requestNonce}.${rawReply}`);

export async function verifyResponse(secret: string, requestNonce: string, rawReply: string, sig: string | null): Promise<boolean> {
  if (!sig || !/^[0-9a-f]{64}$/.test(sig)) return false;
  return safeEqual(await signResponse(secret, requestNonce, rawReply), sig);
}

export type VerifyResult = { ok: true; nonce: string } | { ok: false; error: string };

/** Signature + key + freshness; nonce replay is checked by the caller-supplied atomic claim. */
export async function verifyRequest(h: Headers, rawBody: string, keyId: string, secret: string, claimNonce: (n: string) => Promise<boolean>, now = Date.now()): Promise<VerifyResult> {
  const key = h.get("x-rq-key"), ts = h.get("x-rq-ts"), nonce = h.get("x-rq-nonce"), sig = h.get("x-rq-sig");
  if (!key || !ts || !nonce || !sig) return { ok: false, error: "missing_signature" };
  if (!safeEqual(key, keyId)) return { ok: false, error: "unknown_key" };
  if (!/^[0-9a-f]{32}$/.test(nonce) || !/^\d{10,16}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig)) return { ok: false, error: "malformed_signature" };
  if (Math.abs(now - Number(ts)) > MAX_SKEW_MS) return { ok: false, error: "expired" };
  if (!safeEqual(await hmacHex(secret, `${ts}.${nonce}.${rawBody}`), sig)) return { ok: false, error: "bad_signature" };
  if (!(await claimNonce(nonce))) return { ok: false, error: "replay" };
  return { ok: true, nonce };
}

export const accessRequestSchema = z.object({
  request_id: z.string().min(1).max(128),
  idempotency_key: z.string().min(1).max(128),
  action: z.enum(["grant", "change", "revoke"]),
  email: z.string().email().max(320),
  role: z.enum(["admin", "manager", "viewer"]),
  tenant: z.string().min(1).max(64),
  actor: z.object({ user_id: z.string().min(1).max(128), email: z.string().email().max(320), aal: z.string() }),
  issued_at: z.union([z.string(), z.number()]),
  expires_at: z.union([z.string(), z.number()]),
  audience: z.string().url(),
  issuer: z.literal(ISSUER),
});
export type AccessRequest = z.infer<typeof accessRequestSchema>;

export const normalizeOrigin = (u: string) => { try { return new URL(u).origin; } catch { return ""; } };
const toMs = (v: string | number) => (typeof v === "number" ? v : Date.parse(v));

export function validateAccessRequest(body: unknown, allowedAudiences: string[], now = Date.now()): { ok: true; req: AccessRequest } | { ok: false; error: string } {
  const p = accessRequestSchema.safeParse(body);
  if (!p.success) return { ok: false, error: "invalid_request" };
  const req = p.data;
  if (!allowedAudiences.map(normalizeOrigin).includes(normalizeOrigin(req.audience))) return { ok: false, error: "wrong_audience" };
  const exp = toMs(req.expires_at);
  if (!Number.isFinite(exp) || exp <= now) return { ok: false, error: "request_expired" };
  if (req.actor.aal !== "aal2") return { ok: false, error: "actor_mfa_required" };
  if (mapRole(req.role, req.tenant).kind === "unsupported") return { ok: false, error: "unsupported_role_or_tenant" };
  return { ok: true, req };
}

/** Maps hub roles onto this app's actual model. No viewer role exists here, and admin is only global. */
export type RoleTarget = { kind: "platform_admin" } | { kind: "dealership"; role: "sales_manager"; dealershipId: string } | { kind: "unsupported" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function mapRole(role: string, tenant: string): RoleTarget {
  if (role === "admin" && tenant === "all") return { kind: "platform_admin" };
  if (role === "manager" && UUID.test(tenant)) return { kind: "dealership", role: "sales_manager", dealershipId: tenant };
  return { kind: "unsupported" };
}

/** Exact-match check of the hub's access introspection reply against the received request. */
type IntroReply = { active?: unknown; actor?: { email?: unknown; user_id?: unknown } | string; request_id?: unknown; action?: unknown; target_email?: unknown; role?: unknown; tenant?: unknown };
export function introspectionMatches(req: AccessRequest, replyIn: Record<string, unknown>): boolean {
  const reply = replyIn as IntroReply;
  if (reply.active !== true) return false;
  const actor = reply.actor;
  const actorOk = typeof actor === "string" ? actor === req.actor.email || actor === req.actor.user_id
    : !!actor && actor.email === req.actor.email && actor.user_id === req.actor.user_id;
  return reply.request_id === req.request_id && reply.action === req.action
    && String(reply.target_email ?? "").toLowerCase() === req.email.toLowerCase()
    && reply.role === req.role && reply.tenant === req.tenant && actorOk;
}
