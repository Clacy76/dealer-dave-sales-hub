import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * A platform administrator asks for a password reset email for another listed administrator.
 * The link goes only to that person's own email (and their confirmed backup email); nobody
 * here sees or chooses a password. `platform_admin_list` re-checks the caller's platform
 * role and two-step verification in the database before anything is sent.
 */
export const sendAdminPasswordReset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const list = await context.supabase.rpc("platform_admin_list");
    if (list.error) return { ok: false as const, error: /Two-step/i.test(list.error.message) ? "Complete two-step verification first, then retry." : "Platform administrator access is required." };
    const target = (list.data ?? []).find((a) => a.user_id === data.userId);
    if (!target?.email) return { ok: false as const, error: "That person is not a current administrator." };
    const { sendStaffPasswordReset } = await import("@/lib/auth/password-reset.server");
    // No origin is passed, so the link always returns to the live DealerIQ site.
    await sendStaffPasswordReset(target.email, undefined, undefined);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const audit = await supabaseAdmin.from("platform_admin_audit").insert({ actor_id: context.userId, action: "password_reset_sent", target_user_id: target.user_id, target_email: target.email });
    if (audit.error) console.error("admin reset audit failed", audit.error.code);
    return { ok: true as const, email: target.email };
  });
