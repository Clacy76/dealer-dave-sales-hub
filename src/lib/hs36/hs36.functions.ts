import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { invitePayload, partnerHeaders } from "./contract";

type Ctx = { supabase: any; userId: string };
function config() {
  const base = process.env["HS36_PARTNER_BASE_URL"], secret = process.env["HS36_PARTNER_SECRET"], tenant = process.env["HS36_PARTNER_TENANT"];
  return base && secret && tenant ? { base: base.replace(/\/$/, ""), secret, tenant, slug: process.env["HS36_PARTNER_SLUG"] ?? "dealeriq" } : null;
}

export const hs36PartnerStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async () => ({ connected: !!config() }));

/** After the customer accepted, register them with HarborShield's signed invite API. HarborShield sends its own invite and links only after the customer signs in there. */
export const hs36SendToHarborShield = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ invitationId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const c = context as Ctx;
    const { data: inv } = await c.supabase.from("hs36_invitations").select("id, dealership_id, customer_id, status, hs36_sync_status, customer:customers(first_name, last_name, email)").eq("id", data.invitationId).maybeSingle();
    if (!inv) throw new Error("Invitation not found.");
    if (inv.status !== "accepted") throw new Error("The customer hasn't accepted yet. Nothing is sent to HarborShield without their acceptance.");
    const cfg = config();
    if (!cfg) return { ok: false as const, reason: "HarborShield hasn't registered DealerIQ as a partner yet, so no account can be created from here. The customer can still sign up at HarborShield360.com." };
    const payload = invitePayload({ dealershipId: inv.dealership_id, customerId: inv.customer_id, email: inv.customer?.email ?? null, firstName: inv.customer?.first_name ?? "Customer", lastName: inv.customer?.last_name ?? null });
    if (!payload) throw new Error("Customer has no email on file for HarborShield's invite.");
    const path = "/api/public/renquest/v1/customers/invite", body = JSON.stringify(payload);
    const res = await fetch(cfg.base + path, { method: "POST", headers: await partnerHeaders({ ...cfg, method: "POST", pathWithQuery: path, body }), body });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const text = await res.text();
    if (!res.ok) {
      console.error(`HarborShield invite failed [${res.status}]: ${text}`);
      await supabaseAdmin.from("hs36_invitations").update({ hs36_sync_status: "failed", updated_at: new Date().toISOString() }).eq("id", inv.id);
      return { ok: false as const, reason: `HarborShield returned ${res.status}.` };
    }
    const j = JSON.parse(text) as { link_id?: string };
    await supabaseAdmin.from("hs36_invitations").update({ hs36_sync_status: "sent", hs36_link_id: j.link_id ?? null, updated_at: new Date().toISOString() }).eq("id", inv.id);
    await c.supabase.from("audit_events").insert({ dealership_id: inv.dealership_id, actor_id: c.userId, action: "hs36.sent_to_harborshield", entity: "hs36_invitation", entity_id: inv.id, details: {} });
    return { ok: true as const, reason: "HarborShield received the invitation and will email the customer to finish sign-up." };
  });
