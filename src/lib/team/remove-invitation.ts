import { supabase } from "@/integrations/supabase/client";

export async function removePendingInvitation(dealershipId: string, invitationId: string) {
  const { data, error } = await supabase.from("invitations").delete()
    .eq("id", invitationId).eq("dealership_id", dealershipId).is("accepted_at", null)
    .select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("This invitation is no longer pending or could not be removed. Refresh the team page.");
}