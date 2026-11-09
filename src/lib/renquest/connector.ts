/** Renquest connector request handlers with injectable dependencies (tested end-to-end with a simulated hub). */
import { HUB_TIMEOUT_MS, introspectionMatches, normalizeOrigin, signRequest, signResponse, validateAccessRequest, verifyRequest, verifyResponse } from "./protocol";

export const SSO_IMPLEMENTED = false;
export const REQUIRED_SECRETS = ["RENQUEST_KEY_ID", "RENQUEST_KEY_SECRET", "RENQUEST_HUB"] as const;

export type Config = { keyId: string; secret: string; hub: string; audiences: string[] };
export type ConfigResult = { ok: true; config: Config } | { ok: false; missing: string[] };

export function readConfig(env: Record<string, string | undefined>, requestOrigin: string): ConfigResult {
  const missing: string[] = REQUIRED_SECRETS.filter((k) => !env[k]);
  const hub = normalizeOrigin(env['RENQUEST_HUB'] ?? "");
  if (env['RENQUEST_HUB'] && (!hub.startsWith("https://"))) missing.push("RENQUEST_HUB (must be https)");
  if (missing.length) return { ok: false, missing };
  const audiences = [requestOrigin, ...(env['RENQUEST_AUDIENCE'] ?? "").split(",")].map((s) => normalizeOrigin(s.trim())).filter(Boolean);
  return { ok: true, config: { keyId: env['RENQUEST_KEY_ID']!, secret: env['RENQUEST_KEY_SECRET']!, hub, audiences } };
}

export interface Store {
  claimNonce(nonce: string): Promise<boolean>;
  handshakeKeyId(): Promise<string | null>;
  recordHandshake(keyId: string): Promise<void>;
  applyAccess(req: { request_id: string; idempotency_key: string; action: string; email: string; role: string; tenant: string; actor: unknown }): Promise<{ ok: boolean; error?: string }>;
  metrics(): Promise<Record<string, unknown>>;
  logEvent(kind: string, ok: boolean, detail: Record<string, unknown>): Promise<void>;
}
export type Deps = { config: ConfigResult; store: Store; fetch: typeof fetch; now?: () => number };

/** Signed POST to the hub; returns parsed JSON only if 200 + valid response signature + matching key/audience. Throws otherwise (fail closed). */
export async function hubPost(cfg: Config, fetchImpl: typeof fetch, path: string, body: unknown, now = Date.now()): Promise<Record<string, unknown>> {
  const raw = JSON.stringify(body);
  const { nonce, headers } = await signRequest(cfg.keyId, cfg.secret, raw, now);
  const res = await fetchImpl(`${cfg.hub}${path}`, { method: "POST", headers, body: raw, signal: AbortSignal.timeout(HUB_TIMEOUT_MS) });
  const text = await res.text();
  if (res.status !== 200) throw new Error(`hub_status_${res.status}`);
  if (!(await verifyResponse(cfg.secret, nonce, text, res.headers.get("x-rq-resp-sig")))) throw new Error("hub_bad_response_signature");
  const json = JSON.parse(text) as Record<string, unknown> & { key_id?: unknown; audience?: unknown };
  if (json.key_id !== undefined && json.key_id !== cfg.keyId) throw new Error("hub_key_mismatch");
  if (json.audience !== undefined && !cfg.audiences.includes(normalizeOrigin(String(json.audience)))) throw new Error("hub_audience_mismatch");
  return json;
}

async function reply(secret: string | null, nonce: string | null, body: unknown, status = 200): Promise<Response> {
  const raw = JSON.stringify(body);
  const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store" };
  if (secret && nonce) headers["x-rq-resp-sig"] = await signResponse(secret, nonce, raw);
  return new Response(raw, { status, headers });
}
const notConfigured = (missing: string[]) => reply(null, null, { ok: false, error: "not_configured", missing, remaining_steps: [
  "Create this app's connection in the Renquest Command Center (allowed address: this app's published https address).",
  "Save RENQUEST_KEY_ID, RENQUEST_KEY_SECRET and RENQUEST_HUB as project secrets.",
  "Run the capability handshake from the Command Center.",
] }, 503);

async function authenticate(request: Request, deps: Deps) {
  if (!deps.config.ok) return { error: await notConfigured(deps.config.missing) };
  const cfg = deps.config.config;
  const raw = await request.text();
  if (raw.length > 16_384) return { error: await reply(null, null, { ok: false, error: "too_large" }, 413) };
  const v = await verifyRequest(request.headers, raw, cfg.keyId, cfg.secret, (n) => deps.store.claimNonce(n), deps.now?.() ?? Date.now());
  if (!v.ok) { await deps.store.logEvent("auth", false, { error: v.error, path: new URL(request.url).pathname }); return { error: await reply(null, null, { ok: false, error: v.error }, 401) }; }
  let body: unknown; try { body = JSON.parse(raw); } catch { return { error: await reply(cfg.secret, v.nonce, { ok: false, error: "invalid_json" }, 400) }; }
  return { cfg, nonce: v.nonce, body };
}

export async function handleCapabilities(request: Request, deps: Deps): Promise<Response> {
  const a = await authenticate(request, deps); if ("error" in a) return a.error!;
  const { cfg, nonce, body } = a as { cfg: Config; nonce: string; body: { challenge?: unknown; key_id?: unknown } };
  const challenge = String(body?.challenge ?? "");
  if (!/^[0-9a-f]{32}$/.test(challenge) || body.key_id !== cfg.keyId) return reply(cfg.secret, nonce, { ok: false, error: "invalid_challenge" }, 400);
  try {
    const self = await hubPost(cfg, deps.fetch, "/api/public/cc/introspect", { type: "selfcheck", challenge }, deps.now?.());
    if (self['active'] !== true) throw new Error("selfcheck_inactive");
  } catch (e) {
    await deps.store.logEvent("handshake", false, { error: e instanceof Error ? e.message : "selfcheck_failed" });
    return reply(cfg.secret, nonce, { ok: false, error: "revocation_check_failed" }, 503);
  }
  await deps.store.recordHandshake(cfg.keyId);
  await deps.store.logEvent("handshake", true, {});
  return reply(cfg.secret, nonce, { challenge, key_id: cfg.keyId, capabilities: { access: { ok: true }, sso: { ok: SSO_IMPLEMENTED } } });
}

export async function handleAccess(request: Request, deps: Deps): Promise<Response> {
  const a = await authenticate(request, deps); if ("error" in a) return a.error!;
  const { cfg, nonce, body } = a as { cfg: Config; nonce: string; body: unknown };
  const deny = async (error: string, status = 403, detail: Record<string, unknown> = {}) => {
    await deps.store.logEvent("access", false, { error, ...detail });
    return reply(cfg.secret, nonce, { ok: false, error, request_id: (body as { request_id?: unknown })?.request_id }, status);
  };
  if ((await deps.store.handshakeKeyId()) !== cfg.keyId) return deny("handshake_required");
  const v = validateAccessRequest(body, cfg.audiences, deps.now?.() ?? Date.now());
  if (!v.ok) return deny(v.error, 400);
  const req = v.req;
  try {
    const intro = await hubPost(cfg, deps.fetch, "/api/public/cc/introspect", { type: "access", request_id: req.request_id }, deps.now?.());
    if (!introspectionMatches(req, intro)) return deny("introspection_mismatch", 403, { request_id: req.request_id });
  } catch (e) {
    return deny("revocation_check_failed", 503, { request_id: req.request_id, reason: e instanceof Error ? e.message : "error" });
  }
  const result = await deps.store.applyAccess({ request_id: req.request_id, idempotency_key: req.idempotency_key, action: req.action, email: req.email, role: req.role, tenant: req.tenant, actor: req.actor });
  return reply(cfg.secret, nonce, result.ok ? { ok: true, request_id: req.request_id } : { ok: false, error: result.error ?? "failed", request_id: req.request_id }, result.ok ? 200 : 409);
}

export async function handleStatus(request: Request, deps: Deps): Promise<Response> {
  const a = await authenticate(request, deps); if ("error" in a) return a.error!;
  const { cfg, nonce } = a as { cfg: Config; nonce: string };
  const handshake = (await deps.store.handshakeKeyId()) === cfg.keyId;
  return reply(cfg.secret, nonce, { ok: true, app: "dealeriq-2", key_id: cfg.keyId, handshake, capabilities: { access: { ok: true }, sso: { ok: SSO_IMPLEMENTED } },
    roles_supported: [{ role: "admin", tenant: "all", maps_to: "platform_admin" }, { role: "manager", tenant: "<dealership id>", maps_to: "sales_manager" }],
    metrics: await deps.store.metrics() });
}
