import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Server-verified platform administrator check used when someone tries to open a
 * dealership workspace they are not a member of. The database enforces the same two
 * rules (platform_admin role + aal2) in `platform_require_admin()`; a browser-side
 * claim is never trusted, and this returns a boolean only — no dealership data.
 */
export const platformWorkspaceAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "platform_admin")
      .maybeSingle();
    if (roleError) throw new Error("Unable to verify platform authority");
    if (role?.role !== "platform_admin") return { allowed: false as const, reason: "role" as const };
    const aal = typeof context.claims["aal"] === "string" ? context.claims["aal"] : null;
    if (aal !== "aal2") return { allowed: false as const, reason: "mfa" as const };
    return { allowed: true as const, reason: null };
  });
