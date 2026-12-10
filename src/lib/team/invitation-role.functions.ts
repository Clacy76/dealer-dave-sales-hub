import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEALERSHIP_ROLE_ORDER, NON_OWNER_LEVEL_ROLES, isDealerManager, isDealerOwner } from "./roles";

export const invitationRoleSchema = z.object({
  dealershipId: z.string().uuid(),
  invitationId: z.string().uuid(),
  currentRole: z.enum(DEALERSHIP_ROLE_ORDER),
  role: z.enum(NON_OWNER_LEVEL_ROLES),
});

/** Narrow privileged write: never updates identities, memberships, tokens or sends email. */
export const saveInvitationRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => invitationRoleSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const [membership, active, invitation] = await Promise.all([
      supabase.from("memberships").select("role").eq("dealership_id", data.dealershipId).eq("user_id", userId).eq("active", true),
      supabase.rpc("dealership_is_active", { _dealership_id: data.dealershipId }),
      supabase.from("invitations").select("id,role,accepted_at,expires_at").eq("dealership_id", data.dealershipId).eq("id", data.invitationId).maybeSingle(),
    ]);
    if (membership.error || active.error || active.data !== true || !isDealerManager((membership.data ?? []).map(m => m.role))) throw new Error("Only an active dealership Owner or Admin can edit invitations.");
    const inv = invitation.data;
    if (invitation.error || !inv || inv.accepted_at || Date.parse(inv.expires_at) <= Date.now()) throw new Error("Only an unexpired, pending invitation can be edited. Refresh the list.");
    if (isDealerOwner([inv.role])) throw new Error("Owner invitations cannot be changed here.");
    if (inv.role !== data.currentRole) throw new Error("This role changed. Refresh the list before saving.");
    if (inv.role === data.role) return { ok: true as const };
    // Direct table UPDATE is intentionally unavailable to authenticated clients.
    // Load privileged access only after verifying this tenant's active manager.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const audit = await supabaseAdmin.from("audit_events").insert({ dealership_id: data.dealershipId, actor_id: userId, action: "invitation.role_change_requested", entity: "invitation", entity_id: inv.id, details: { from_role: inv.role, to_role: data.role } });
    if (audit.error) throw new Error("The role change could not be recorded. Nothing was changed.");
    const saved = await supabaseAdmin.from("invitations").update({ role: data.role })
      .eq("dealership_id", data.dealershipId).eq("id", inv.id).eq("role", data.currentRole)
      .is("accepted_at", null).gt("expires_at", new Date().toISOString()).select("id").maybeSingle();
    if (saved.error || !saved.data) throw new Error("The invitation could not be updated or is no longer pending. Refresh the list.");
    return { ok: true as const };
  });