import { clickToConfirmUrl } from "./confirm-link";
import { resetRecipients, safeResetOrigin } from "./password-reset";
import { resetRedirect } from "@/lib/sales/login";

/** Sends one reset link to the account email and any saved recovery email. Never reveals which exist. */
export async function sendStaffPasswordReset(email: string, origin: string | undefined, next: string | undefined) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const base = safeResetOrigin(origin);
  const redirectTo = resetRedirect(base, next);
  const profile = await supabaseAdmin.from("profiles").select("id").ilike("email", email).limit(1).maybeSingle();
  const recovery = profile.data
    ? await supabaseAdmin.from("staff_recovery_emails").select("recovery_email").eq("user_id", profile.data.id).maybeSingle()
    : null;
  const backup = recovery?.data?.recovery_email ?? null;

  if (!backup) {
    const { error } = await supabaseAdmin.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) console.error("password reset (standard) failed", error.status);
    return;
  }
  const link = await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo } });
  const actionLink = link.data?.properties?.action_link;
  if (link.error || !actionLink) {
    console.error("password reset link failed", link.error?.status);
    return;
  }
  const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
  const url = clickToConfirmUrl(actionLink, base);
  for (const to of resetRecipients(email, backup)) {
    try { await sendTemplateEmail("staff-password-reset", to, { templateData: { resetUrl: url, isRecoveryAddress: to !== email } }); }
    catch (e) { console.error("password reset email failed", e instanceof Error ? e.name : "unknown"); }
  }
}
