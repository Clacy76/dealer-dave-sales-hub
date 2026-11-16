import { describe, expect, it } from "vitest";
import { handleProvisioning, type ProvisionStore } from "./handler";
import { PROVISIONING_PATH, signProvisioning, type ProvisionResult, type ProvisioningRequest } from "./protocol";
import { dashboardPath } from "@/lib/dashboard-navigation";

const SECRET = "s".repeat(48);
const NOW = 1_800_000_000;
let n = 0; const nonce = () => (++n).toString(16).padStart(32, "0");
const body = (id = "agr_123", email = "owner@example.com", name = "Test Motors") => JSON.stringify({ version: 1, source_agreement_id: id, owner: { email }, dealership: { name, location: { city: "Dallas", state: "tx" } } });

/** In-memory model of provision_registration: serialized per agreement, idempotent, transactional. */
function fakeStore(existingNames: string[] = [], failOnce = false) {
  const nonces = new Set<string>(); const rows = new Map<string, ProvisionResult & { email: string }>(); let dealers = 0; let fail = failOnce; let lock = Promise.resolve();
  const store: ProvisionStore & { dealers: () => number } = {
    dealers: () => dealers,
    async claimNonce(x) { if (nonces.has(x)) return false; nonces.add(x); return true; },
    async provision(_s, req: ProvisioningRequest) {
      const run = async () => {
        const prior = rows.get(req.source_agreement_id);
        if (prior) return prior.email !== req.owner.email ? { ok: false as const, error: "agreement_conflict" } : { ok: true as const, result: { ...prior, replay: true } };
        if (fail) { fail = false; return { ok: false as const, error: "provisioning_failed" }; } // rolled back: nothing persisted
        await new Promise((r) => setTimeout(r, 5));
        const review = existingNames.some((e) => e.toLowerCase().replace(/[^a-z0-9]/g, "") === req.dealership.name.toLowerCase().replace(/[^a-z0-9]/g, ""));
        if (!review) dealers++;
        const res = { email: req.owner.email, provisioning_id: `p-${req.source_agreement_id}`, status: review ? "review_required" as const : "provisioned" as const, replay: false, dealership_id: review ? null : `d-${dealers}`, claim_token: review ? null : "tok", claim_expires_at: review ? null : "2026-12-01T00:00:00Z", owner_claimed: false };
        rows.set(req.source_agreement_id, res); return { ok: true as const, result: res };
      };
      const p = lock.then(run); lock = p.then(() => undefined); return p;
    },
  };
  return store;
}
async function call(store: ProvisionStore, raw: string, o: { secret?: string; ts?: number; nonce?: string; tamper?: boolean } = {}) {
  const h = await signProvisioning(o.secret ?? SECRET, raw, o.ts ?? NOW, o.nonce ?? nonce());
  const req = new Request(`https://newlook.dealeriq.co${PROVISIONING_PATH}`, { method: "POST", headers: h, body: o.tamper ? raw.replace("Test", "Evil") : raw });
  const res = await handleProvisioning(req, { secret: SECRET, origin: "https://newlook.dealeriq.co", store, nowSeconds: () => NOW });
  return { status: res.status, json: await res.json() as { ok?: boolean; error?: string; dealership_id?: string | null; replay?: boolean; status?: string; claim_url?: string | null } };
}

describe("registration provisioning receiver", () => {
  it("creates a dealership and returns a claim link", async () => {
    const r = await call(fakeStore(), body());
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ ok: true, status: "provisioned", replay: false, dealership_id: "d-1", claim_url: "https://newlook.dealeriq.co/invite/tok" });
  });
  it("rejects wrong secret, tampered body, stale timestamp and missing headers", async () => {
    const s = fakeStore();
    expect((await call(s, body(), { secret: "x".repeat(48) })).json.error).toBe("bad_signature");
    expect((await call(s, body(), { tamper: true })).json.error).toBe("bad_signature");
    expect((await call(s, body(), { ts: NOW - 301 })).json.error).toBe("expired");
    const res = await handleProvisioning(new Request("https://x" + PROVISIONING_PATH, { method: "POST", body: body() }), { secret: SECRET, origin: "https://x", store: s, nowSeconds: () => NOW });
    expect(res.status).toBe(401);
    expect(s.dealers()).toBe(0);
  });
  it("rejects a replayed nonce", async () => {
    const s = fakeStore(); const fixed = nonce();
    expect((await call(s, body(), { nonce: fixed })).status).toBe(200);
    const again = await call(s, body(), { nonce: fixed });
    expect(again.status).toBe(409); expect(again.json.error).toBe("replay");
  });
  it("is unconfigured without a strong secret", async () => {
    const res = await handleProvisioning(new Request("https://x" + PROVISIONING_PATH, { method: "POST", body: body() }), { secret: undefined, origin: "https://x", store: fakeStore() });
    expect(res.status).toBe(503);
  });
  it("retries with the same agreement ID reuse the same dealership", async () => {
    const s = fakeStore();
    const a = await call(s, body()); const b = await call(s, body());
    expect(b.json).toMatchObject({ replay: true, dealership_id: a.json.dealership_id }); expect(s.dealers()).toBe(1);
  });
  it("concurrent duplicate calls create one dealership", async () => {
    const s = fakeStore();
    const rs = await Promise.all([1, 2, 3, 4].map(() => call(s, body())));
    expect(new Set(rs.map((r) => r.json.dealership_id))).toEqual(new Set(["d-1"]));
    expect(rs.filter((r) => r.json.replay === false)).toHaveLength(1); expect(s.dealers()).toBe(1);
  });
  it("a failed attempt persists nothing and a retry succeeds", async () => {
    const s = fakeStore([], true);
    expect((await call(s, body())).status).toBe(500); expect(s.dealers()).toBe(0);
    expect((await call(s, body())).json).toMatchObject({ ok: true, replay: false, dealership_id: "d-1" });
  });
  it("same agreement with a different owner email is refused", async () => {
    const s = fakeStore(); await call(s, body());
    const r = await call(s, body("agr_123", "attacker@example.com"));
    expect(r.status).toBe(409); expect(r.json.error).toBe("agreement_conflict");
  });
  it("a name matching an existing dealership is held for review, not created", async () => {
    const s = fakeStore(["Hiline Motors"]);
    const r = await call(s, body("agr_9", "x@example.com", "HiLine  motors"));
    expect(r.json).toMatchObject({ status: "review_required", dealership_id: null, claim_url: null }); expect(s.dealers()).toBe(0);
  });
  it("rejects invalid payloads", async () => {
    const r = await call(fakeStore(), JSON.stringify({ version: 1, source_agreement_id: "a b", owner: { email: "nope" }, dealership: { name: "X", website: "http://x" } }));
    expect(r.status).toBe(422);
  });
  it("claimed owner lands on their dealership dashboard, not the create screen", () => {
    expect(dashboardPath([{ dealership_id: "d-1", role: "owner" }])).toBe("/d/d-1");
    expect(dashboardPath([])).toBe("/app");
  });
});
