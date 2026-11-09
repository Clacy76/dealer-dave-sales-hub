import { describe, it, expect, beforeEach } from "vitest";
import { handleAccess, handleCapabilities, handleStatus, readConfig, type Deps, type Store } from "./connector";
import { mapRole, randomNonce, signRequest, signResponse, verifyResponse } from "./protocol";

const KEY = "rq_test", SECRET = "s".repeat(48), HUB = "https://hub.example", APP = "https://app.example";
const DEALER = "11111111-2222-4333-8444-555555555555";
let state: { nonces: Set<string>; handshake: string | null; grants: Map<string, unknown>; applied: number; events: unknown[]; hubActive: boolean; hubDown: boolean; hubBadSig: boolean; introOverride?: Record<string, unknown> };

const store = (): Store => ({
  async claimNonce(n) { if (state.nonces.has(n)) return false; state.nonces.add(n); return true; },
  async handshakeKeyId() { return state.handshake; },
  async recordHandshake(k) { state.handshake = k; },
  async applyAccess(r) { if (state.grants.has(r.request_id)) return state.grants.get(r.request_id) as never; state.applied++; const res = { ok: true }; state.grants.set(r.request_id, res); return res; },
  async metrics() { return { dealerships: 2 }; },
  async logEvent(kind, ok, detail) { state.events.push({ kind, ok, detail }); },
});

let lastAccess: Record<string, unknown> = {};
const fakeHub: typeof fetch = async (url, init) => {
  if (state.hubDown) throw new Error("network");
  const h = new Headers(init!.headers); const nonce = h.get("x-rq-nonce")!; const body = JSON.parse(String(init!.body));
  let out: Record<string, unknown>;
  if (!state.hubActive) return new Response("{}", { status: 401 });
  if (body.type === "selfcheck") out = { active: true, key_id: KEY };
  else out = state.introOverride ?? { active: true, ...lastAccess, target_email: lastAccess['email'] };
  const raw = JSON.stringify(out);
  const sig = state.hubBadSig ? "0".repeat(64) : await signResponse(SECRET, nonce, raw);
  expect(String(url).startsWith(HUB)).toBe(true);
  return new Response(raw, { status: 200, headers: { "x-rq-resp-sig": sig } });
};
const deps = (over: Partial<Deps> = {}): Deps => ({ config: readConfig({ RENQUEST_KEY_ID: KEY, RENQUEST_KEY_SECRET: SECRET, RENQUEST_HUB: HUB }, APP), store: store(), fetch: fakeHub, ...over });
async function call(path: string, body: unknown, opts: { secret?: string; ts?: number; nonce?: string } = {}) {
  const raw = JSON.stringify(body);
  const { nonce, headers } = await signRequest(KEY, opts.secret ?? SECRET, raw, opts.ts ?? Date.now(), opts.nonce ?? randomNonce());
  return { nonce, req: new Request(`${APP}${path}`, { method: "POST", headers, body: raw }) };
}
const access = (o: Record<string, unknown> = {}) => ({ request_id: "req-1", idempotency_key: "idem-1", action: "grant", email: "pat@example.com", role: "manager", tenant: DEALER,
  actor: { user_id: "hub-u1", email: "curtis@example.com", aal: "aal2" }, issued_at: Date.now(), expires_at: Date.now() + 60_000, audience: APP, issuer: "renquest-command-center", ...o });
async function handshake() { const { req } = await call("/api/public/renquest/capabilities", { challenge: "a".repeat(32), key_id: KEY }); return handleCapabilities(req, deps()); }
async function sendAccess(body: Record<string, unknown>, d = deps()) { lastAccess = body; const { req, nonce } = await call("/api/public/renquest/access", body); const res = await handleAccess(req, d); return { res, nonce, json: JSON.parse(await res.clone().text()), raw: await res.text() }; }

beforeEach(() => { state = { nonces: new Set(), handshake: null, grants: new Map(), applied: 0, events: [], hubActive: true, hubDown: false, hubBadSig: false }; });

describe("Renquest connector", () => {
  it("reports not_configured with missing secret names and no values", async () => {
    const { req } = await call("/x", {});
    const res = await handleStatus(req, deps({ config: readConfig({}, APP) }));
    expect(res.status).toBe(503);
    expect((await res.json()).missing).toEqual(["RENQUEST_KEY_ID", "RENQUEST_KEY_SECRET", "RENQUEST_HUB"]);
  });
  it("handshake runs hub selfcheck, signs reply, reports sso false", async () => {
    const res = await handshake(); const raw = await res.text();
    expect(res.status).toBe(200);
    expect(JSON.parse(raw).capabilities).toEqual({ access: { ok: true }, sso: { ok: false } });
    expect(state.handshake).toBe(KEY);
  });
  it("handshake fails closed when hub revocation check is unreachable", async () => { state.hubDown = true; expect((await handshake()).status).toBe(503); expect(state.handshake).toBeNull(); });
  it("rejects bad signature", async () => { const { req } = await call("/x", access(), { secret: "wrong" }); expect((await handleAccess(req, deps())).status).toBe(401); });
  it("rejects stale timestamp", async () => { const { req } = await call("/x", access(), { ts: Date.now() - 6 * 60_000 }); expect((await handleAccess(req, deps())).status).toBe(401); });
  it("rejects replayed nonce", async () => {
    await handshake(); const n = randomNonce();
    const a = await call("/x", access(), { nonce: n }); lastAccess = access(); expect((await handleAccess(a.req, deps())).status).toBe(200);
    const b = await call("/x", access(), { nonce: n }); expect((await handleAccess(b.req, deps())).status).toBe(401);
  });
  it("denies access before handshake", async () => { expect((await sendAccess(access())).json.error).toBe("handshake_required"); });
  it("grants with signed reply and is idempotent", async () => {
    await handshake();
    const r1 = await sendAccess(access()); expect(r1.json).toEqual({ ok: true, request_id: "req-1" });
    expect(await verifyResponse(SECRET, r1.nonce, r1.raw, r1.res.headers.get("x-rq-resp-sig"))).toBe(true);
    await sendAccess(access()); expect(state.applied).toBe(1);
  });
  it("rejects expired request, wrong audience, missing MFA", async () => {
    await handshake();
    expect((await sendAccess(access({ expires_at: Date.now() - 1 }))).json.error).toBe("request_expired");
    expect((await sendAccess(access({ audience: "https://evil.example" }))).json.error).toBe("wrong_audience");
    expect((await sendAccess(access({ actor: { user_id: "u", email: "a@b.co", aal: "aal1" } }))).json.error).toBe("actor_mfa_required");
  });
  it("rejects unsupported roles and wrong tenant shapes", async () => {
    await handshake();
    expect((await sendAccess(access({ role: "viewer" }))).json.error).toBe("unsupported_role_or_tenant");
    expect((await sendAccess(access({ role: "admin", tenant: DEALER }))).json.error).toBe("unsupported_role_or_tenant");
    expect((await sendAccess(access({ role: "manager", tenant: "all" }))).json.error).toBe("unsupported_role_or_tenant");
    expect(state.applied).toBe(0);
  });
  it("denies when hub introspection mismatches tenant", async () => {
    await handshake(); state.introOverride = { active: true, ...access(), target_email: "pat@example.com", tenant: "99999999-2222-4333-8444-555555555555" };
    expect((await sendAccess(access())).json.error).toBe("introspection_mismatch"); expect(state.applied).toBe(0);
  });
  it("fails closed after hub revocation (401), bad hub signature, or network error", async () => {
    await handshake();
    state.hubActive = false; expect((await sendAccess(access({ request_id: "r2" }))).json.error).toBe("revocation_check_failed");
    state.hubActive = true; state.hubBadSig = true; expect((await sendAccess(access({ request_id: "r3" }))).json.error).toBe("revocation_check_failed");
    state.hubBadSig = false; state.hubDown = true; expect((await sendAccess(access({ request_id: "r4" }))).json.error).toBe("revocation_check_failed");
    state.hubDown = false; state.introOverride = { active: false }; expect((await sendAccess(access({ request_id: "r5" }))).json.error).toBe("introspection_mismatch");
    expect(state.applied).toBe(0);
  });
  it("role map never yields owner", () => {
    expect(mapRole("admin", "all")).toEqual({ kind: "platform_admin" });
    expect(mapRole("manager", DEALER)).toEqual({ kind: "dealership", role: "sales_manager", dealershipId: DEALER });
    expect(mapRole("owner", "all").kind).toBe("unsupported");
  });
});
