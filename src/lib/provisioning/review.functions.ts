import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Platform-admin review of website registrations; RLS limits reads to platform admins, the RPC re-checks admin + aal2. */
export const listProvisioning = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("registration_provisioning")
      .select("id,source_agreement_id,owner_email,status,dealership_id,candidate_ids,review_reason,request,created_at,resolved_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("Registrations unavailable");
    return (data ?? []).map((r) => ({ ...r, dealership_name: String((r.request as { dealership?: { name?: string } } | null)?.dealership?.name ?? "") }));
  });

export const resolveProvisioning = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), action: z.enum(["map", "create", "dismiss"]), dealershipId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase.rpc("platform_provisioning_resolve", { _id: data.id, _action: data.action, ...(data.dealershipId ? { _dealership_id: data.dealershipId } : {}) });
    if (error) return { ok: false as const, error: /aal|Two-step/i.test(error.message) ? "Two-step verification is required for this session." : /already_resolved|dealership_inactive|not_found/.exec(error.message)?.[0] ?? "Nothing was changed." };
    const token = (r as { claim_token?: string | null } | null)?.claim_token ?? null;
    return { ok: true as const, claimPath: token ? `/invite/${token}` : null };
  });
