import type { ProvisionDeps, ProvisionStore } from "./handler";
import { SECRET_ENV } from "./protocol";

/** Service-role RPCs only, invoked after signature verification. */
export async function productionProvisionDeps(request: Request): Promise<ProvisionDeps> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const store: ProvisionStore = {
    async claimNonce(nonce) { const { data, error } = await db.rpc("provisioning_claim_nonce", { _nonce: nonce, _ttl_seconds: 900 }); return !error && data === true; },
    async provision(source, req) {
      const payload = { dealership: req.dealership, owner_name: req.owner.name ?? null };
      const { data, error } = await db.rpc("provision_registration", { _source: source, _agreement_id: req.source_agreement_id, _owner_email: req.owner.email, _request: payload });
      if (error) { console.error("provisioning rpc failed", error.code); return { ok: false, error: /agreement_conflict|invalid_email|invalid_name|invalid_source/.exec(error.message)?.[0] ?? "provisioning_failed" }; }
      return { ok: true, result: data as never };
    },
  };
  return { secret: process.env[SECRET_ENV], origin: new URL(request.url).origin, store };
}
