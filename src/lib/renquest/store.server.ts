import type { Deps, Store } from "./connector";
import { readConfig } from "./connector";

/** Production dependencies: service-role RPCs only, called after the request signature is verified. */
export async function productionDeps(request: Request): Promise<Deps> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin;
  const store: Store = {
    async claimNonce(nonce) { const { data, error } = await db.rpc("renquest_claim_nonce", { _nonce: nonce, _ttl_seconds: 600 }); return !error && data === true; },
    async handshakeKeyId() { const { data } = await db.from("renquest_connector_state").select("key_id, handshake_at").eq("id", true).maybeSingle(); return data?.handshake_at ? data.key_id : null; },
    async recordHandshake(keyId) { await db.from("renquest_connector_state").upsert({ id: true, key_id: keyId, handshake_at: new Date().toISOString() }); },
    async applyAccess(r) {
      const { data, error } = await db.rpc("renquest_apply_access", { _request_id: r.request_id, _idempotency_key: r.idempotency_key, _action: r.action, _email: r.email, _role: r.role, _tenant: r.tenant, _actor: r.actor as never });
      if (error) return { ok: false, error: "apply_failed" };
      return data as { ok: boolean; error?: string };
    },
    async metrics() { const { data } = await db.rpc("renquest_metrics"); return (data ?? {}) as Record<string, unknown>; },
    async logEvent(kind, ok, detail) { await db.from("renquest_connector_events").insert({ kind, ok, detail: detail as never }); },
  };
  return { config: readConfig(process.env as Record<string, string | undefined>, new URL(request.url).origin), store, fetch };
}
