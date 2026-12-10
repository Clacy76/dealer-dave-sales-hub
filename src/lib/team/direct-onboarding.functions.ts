import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { directOnboardingSchema } from "./direct-onboarding";

export type DirectOnboardingResult = {
  membershipId: string;
  status: "created" | "attached";
};

export const directOnboardTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => directOnboardingSchema.parse(input))
  .handler(async ({ data, context }): Promise<DirectOnboardingResult> => {
    const { supabase, userId } = context;
    const [membership, active] = await Promise.all([
      supabase.from("memberships").select("role").eq("dealership_id", data.dealershipId).eq("user_id", userId).eq("active", true),
      supabase.rpc("dealership_is_active", { _dealership_id: data.dealershipId }),
    ]);
    if (membership.error || active.error || active.data !== true || !membership.data?.some(m => m.role === "owner" || m.role === "sales_manager")) {
      throw new Error("An active dealership Owner or Admin must confirm direct onboarding.");
    }

    // A confirmed existing account keeps its own password; never reset it here.
    const existing = await supabase.rpc("direct_onboard_team_member", {
      _dealership_id: data.dealershipId,
      _email: data.email,
      _role: data.role,
    });
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) return { membershipId: existing.data, status: "attached" };

    // The manager explicitly chose in-person onboarding with a one-time password,
    // so a separate email-confirmation link is not required for this new account.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (created.error || !created.data.user) {
      throw new Error("The account could not be created. Check whether this email already has an unconfirmed account, then retry.");
    }

    const userIdCreated = created.data.user.id;
    const linked = await supabase.rpc("direct_onboard_team_member", {
      _dealership_id: data.dealershipId,
      _email: data.email,
      _role: data.role,
    });
    if (linked.error || !linked.data) {
      // Roll back only the account created by this attempt; no store access was granted.
      await supabaseAdmin.auth.admin.deleteUser(userIdCreated).catch(() => undefined);
      throw new Error("Direct onboarding could not finish. No dealership access was granted; retry after checking the account details.");
    }
    return { membershipId: linked.data, status: "created" };
  });
