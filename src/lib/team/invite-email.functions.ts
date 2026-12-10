import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ROLE_LABELS, type DealershipRole } from "@/lib/modules";
import { isDealerManager } from "./roles";

const LIVE_STAFF_ORIGIN = "https://newlook.dealeriq.co";

/** Emails an existing pending invitation to its own address. RLS decides which invitations the caller can see; recipient is never taken from the browser. */
export const emailInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ invitationId: z.string().uuid(), resend: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: inv, error } = await supabase.from("invitations").select("id, token, email, role, dealership_id, accepted_at, dealerships(name)").eq("id", data.invitationId).maybeSingle();
    if (error || !inv) return { ok: false as const, message: "Invitation not found or you can't manage it." };
    if (inv.accepted_at) return { ok: false as const, message: "This invitation was already accepted." };
    const { data: mine } = await supabase.from("memberships").select("role").eq("user_id", userId).eq("dealership_id", inv.dealership_id).eq("active", true);
    if (!isDealerManager((mine ?? []).map((m) => m.role))) return { ok: false as const, message: "Only owners and store admins can send invitations." };
    const { data: me } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    try {
      const r = await sendTemplateEmail("staff-invitation", inv.email, {
        templateData: {
          dealershipName: (inv.dealerships as { name?: string } | null)?.name ?? "your dealership",
          roleLabel: ROLE_LABELS[inv.role as DealershipRole] ?? undefined,
          inviterName: me?.full_name ?? undefined,
          inviteUrl: `${LIVE_STAFF_ORIGIN}/invite/${inv.token}`,
        },
        idempotencyKey: data.resend ? `staff-invitation-${inv.id}-${Date.now()}` : `staff-invitation-${inv.id}`,
      });
      if (!r.sent) return { ok: false as const, message: "This address has blocked or bounced our emails. Copy the link and send it another way." };
      return { ok: true as const };
    } catch (e) {
      const code = (e as { code?: string }).code;
      console.error("invitation email failed", code);
      return { ok: false as const, message: code === "domain_not_verified" ? "Email sending is still being verified. Copy the link for now." : "The email couldn't be sent. Copy the link for now." };
    }
  });
