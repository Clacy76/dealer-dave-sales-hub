import { supabase } from "@/integrations/supabase/client";

export const canCloseBoardDeal = (status: string) => ["approved", "fi_handoff", "sold"].includes(status);

/** Uses the caller's RLS and the existing deal guard; never creates a deal or skips approval. */
export async function recordBoardSale(dealershipId: string, userId: string, customerId: string) {
  const customer = await supabase.from("customers").select("id, status").eq("dealership_id", dealershipId).eq("assigned_to", userId).eq("id", customerId).single();
  if (customer.error) throw customer.error;
  if (customer.data.status === "sold") return;
  if (customer.data.status === "lost") throw new Error("Reopen this lead before recording a sale.");
  const deals = await supabase.from("deals").select("id, status").eq("dealership_id", dealershipId).eq("customer_id", customerId).neq("status", "lost").order("updated_at", { ascending: false }).limit(2);
  if (deals.error) throw deals.error;
  if ((deals.data?.length ?? 0) > 1) throw new Error("This customer has multiple deals. Review them in Deal Desk before recording the sale.");
  const deal = deals.data?.[0];
  if (deal && !canCloseBoardDeal(deal.status)) throw new Error("Open the deal worksheet and complete manager approval before marking it sold.");
  if (deal && deal.status !== "sold") {
    const closed = await supabase.from("deals").update({ status: "sold" }).eq("dealership_id", dealershipId).eq("id", deal.id).eq("status", deal.status).select("id").single();
    if (closed.error) throw closed.error;
  }
  const saved = await supabase.from("customers").update({ status: "sold", updated_at: new Date().toISOString() }).eq("dealership_id", dealershipId).eq("assigned_to", userId).eq("id", customerId).eq("status", customer.data.status).select("id").single();
  if (saved.error) throw new Error("The board sale was not saved. Refresh and try again; any completed deal closure is retained.");
}