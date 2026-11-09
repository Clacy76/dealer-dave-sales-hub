import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { REQUIRED_SECRETS, SSO_IMPLEMENTED } from "./connector";

type Ctx = { supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "platform_admin" }) => PromiseLike<{ data: unknown }> }; userId: string; claims: Record<string, unknown> };
async function requirePlatformAdmin(ctx: Ctx) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "platform_admin" });
  if (data !== true) throw new Error("Platform administrator role required");
}

/** Connection status for platform admins. Reports only whether each secret is set — never values. */
export const getConnectorStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context as unknown as Ctx);
    const secrets = REQUIRED_SECRETS.map((name) => ({ name, set: !!process.env[name] }));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: state }, { data: events }] = await Promise.all([
      supabaseAdmin.from("renquest_connector_state").select("key_id, handshake_at, last_grant_at").eq("id", true).maybeSingle(),
      supabaseAdmin.from("renquest_connector_events").select("id, kind, ok, detail, created_at").order("created_at", { ascending: false }).limit(15),
    ]);
    const keyId = process.env["RENQUEST_KEY_ID"];
    const handshakeCurrent = !!state?.handshake_at && !!keyId && state.key_id === keyId;
    return { secrets, configured: secrets.every((s) => s.set), handshakeAt: handshakeCurrent ? state!.handshake_at : null,
      lastGrantAt: state?.last_grant_at ?? null, ssoImplemented: SSO_IMPLEMENTED, events: events ?? [] };
  });

/** Proves this app holds the credential (hub /verify). Requires two-step verification. Enables nothing by itself. */
export const verifyConnectorCredential = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as unknown as Ctx;
    await requirePlatformAdmin(ctx);
    if (ctx.claims["aal"] !== "aal2") return { ok: false, error: "Two-step verification is required for this action." };
    const { readConfig, hubPost } = await import("./connector");
    const cfg = readConfig(process.env as Record<string, string | undefined>, "https://invalid.local");
    if (!cfg.ok) return { ok: false, error: `Not configured. Missing: ${cfg.missing.join(", ")}` };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      await hubPost(cfg.config, fetch, "/api/public/cc/verify", {});
      await supabaseAdmin.from("renquest_connector_events").insert({ kind: "verify", ok: true, detail: { actor: ctx.userId } });
      return { ok: true as const };
    } catch (e) {
      const reason = e instanceof Error ? e.message : "error";
      await supabaseAdmin.from("renquest_connector_events").insert({ kind: "verify", ok: false, detail: { actor: ctx.userId, reason } });
      return { ok: false, error: `The Command Center did not confirm the credential (${reason}).` };
    }
  });
