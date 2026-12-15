import { supabase } from "@/integrations/supabase/client";

/** Existing RLS/deal_guard owns transitions; a failed board sync never hides a completed closure. */
export async function saveDealStatus(dealershipId: string, dealId: string, customerId: string, patch: { status: string; submitted_pencil_id?: string; decision_note?: string | null }) {
  const result = await supabase.from("deals").update(patch).eq("dealership_id", dealershipId).eq("id", dealId).select("id").single();
  if (result.error) throw result.error;
  if (patch.status !== "sold") return { boardSaved: true };
  const board = await supabase.from("customers").update({ status: "sold", updated_at: new Date().toISOString() }).eq("dealership_id", dealershipId).eq("id", customerId).select("id").single();
  return { boardSaved: !board.error };
}