import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recoveryEmailSchema } from "@/lib/auth/password-reset";

/** Manager saves a backup recovery email for a team member; the database RPC enforces who may. */
export const setTeamRecoveryEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    dealershipId: z.string().uuid(),
    workEmail: z.string().trim().email().max(254).transform(e => e.toLowerCase()),
    recoveryEmail: recoveryEmailSchema,
  }).refine(d => d.workEmail !== d.recoveryEmail, { message: "Use a different email than the work email", path: ["recoveryEmail"] }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const profile = await supabaseAdmin.from("profiles").select("id").ilike("email", data.workEmail).limit(1).maybeSingle();
    if (profile.error || !profile.data) throw new Error("That team member's account was not found.");
    const { error } = await context.supabase.rpc("set_team_recovery_email", { _dealership_id: data.dealershipId, _user_id: profile.data.id, _email: data.recoveryEmail });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
