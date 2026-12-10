import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ROLE_LABELS } from "@/lib/modules";
import { isDealerManager } from "./roles";

/** Same verified-recipient/template/idempotency contract as individual staff invitations, without nested RPC. */
export async function sendRosterInvitation(supabase: SupabaseClient<Database>, userId: string, dealershipId: string, id: string) {
  const [inv, membership, active] = await Promise.all([
    supabase.from("invitations").select("id,token,email,role,accepted_at,expires_at,dealerships(name)").eq("id", id).eq("dealership_id", dealershipId).maybeSingle(),
    supabase.from("memberships").select("role").eq("dealership_id", dealershipId).eq("user_id", userId).eq("active", true),
    supabase.rpc("dealership_is_active", { _dealership_id: dealershipId }),
  ]);
  if (inv.error || membership.error || active.error || active.data !== true || !isDealerManager((membership.data ?? []).map(m => m.role)) || !inv.data || inv.data.accepted_at || Date.parse(inv.data.expires_at) <= Date.now()) return { ok: false, message: "Invitation is no longer available to send." };
  try {
    const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
    const result = await sendTemplateEmail("staff-invitation", inv.data.email, { templateData: { dealershipName: inv.data.dealerships?.name ?? "your dealership", roleLabel: ROLE_LABELS[inv.data.role], inviteUrl: `https://newlook.dealeriq.co/invite/${inv.data.token}` }, idempotencyKey: `staff-invitation-${id}` });
    return result.sent ? { ok: true } : { ok: false, message: "Email was not sent; the invitation link remains available in Team." };
  } catch { return { ok: false, message: "Email sending is unavailable; use the invitation link in Team." }; }
}