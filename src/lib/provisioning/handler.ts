/** Provisioning receiver with injectable deps (tested without network or database). */
import { MAX_BODY_BYTES, PROVISIONING_PATH, SOURCE_SYSTEM, claimUrl, requestSchema, verifyProvisioning, type ProvisionResult, type ProvisioningRequest } from "./protocol";

export type ProvisionStore = {
  claimNonce(nonce: string): Promise<boolean>;
  provision(source: string, req: ProvisioningRequest): Promise<{ ok: true; result: ProvisionResult } | { ok: false; error: string }>;
};
export type ProvisionDeps = { secret: string | undefined; origin: string; store: ProvisionStore; nowSeconds?: () => number };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const KNOWN = new Set(["agreement_conflict", "invalid_email", "invalid_name", "invalid_source"]);

async function readCapped(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader(); const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    n += value.byteLength; if (n > MAX_BODY_BYTES) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.byteLength; }
  return new TextDecoder().decode(all);
}

export async function handleProvisioning(request: Request, deps: ProvisionDeps): Promise<Response> {
  if (!deps.secret || deps.secret.length < 32) return json({ ok: false, error: "not_configured" }, 503);
  const raw = await readCapped(request);
  if (raw === null) return json({ ok: false, error: "body_too_large" }, 413);
  const v = await verifyProvisioning(request.headers, raw, deps.secret, (n) => deps.store.claimNonce(n), deps.nowSeconds?.() ?? Date.now() / 1000, PROVISIONING_PATH);
  if (!v.ok) return json({ ok: false, error: v.error }, v.error === "replay" ? 409 : 401);
  let body: unknown; try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return json({ ok: false, error: "invalid_request", fields: parsed.error.issues.map((i) => i.path.join(".")) }, 422);
  const r = await deps.store.provision(SOURCE_SYSTEM, parsed.data);
  if (!r.ok) {
    const code = KNOWN.has(r.error) ? r.error : "provisioning_failed";
    return json({ ok: false, error: code, source_agreement_id: parsed.data.source_agreement_id }, code === "agreement_conflict" ? 409 : code === "provisioning_failed" ? 500 : 422);
  }
  const x = r.result;
  return json({ ok: true, source_agreement_id: parsed.data.source_agreement_id, provisioning_id: x.provisioning_id, status: x.status, replay: x.replay,
    dealership_id: x.dealership_id, owner_claimed: x.owner_claimed, claim_url: claimUrl(deps.origin, x.claim_token), claim_expires_at: x.claim_expires_at });
}
