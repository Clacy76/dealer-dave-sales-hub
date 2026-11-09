import { supabase } from "@/integrations/supabase/client";
import { inquiryVehicleId } from "./inquiry-vehicle";

/** Reads only RLS-visible submitted QR inquiries. No new schema is queried yet. */
export async function latestInquiryVehicle(dealershipId: string, customerId: string, legacy: string | null) {
  const { data, error } = await supabase.from("dave_qr_chats")
    .select("facts, conversation_id").eq("dealership_id", dealershipId).eq("customer_id", customerId)
    .not("conversation_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error; // Fail closed; never show A on an unreadable B inquiry.
  return inquiryVehicleId(data, legacy);
}