import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Exact count requests are independent of the bounded customer/task previews. All reads retain RLS. */
export function salespersonProfileQuery(dealershipId: string, userId: string, year: number, month: number) {
  return queryOptions({
    queryKey: ["tower-salesperson-profile", dealershipId, userId, year, month],
    queryFn: async () => {
      const start = new Date(year, month, 1).toISOString();
      const end = new Date(year, month + 1, 1).toISOString();
      const now = new Date().toISOString();
      const customers = () => supabase.from("customers").select("id", { count: "exact", head: true }).eq("dealership_id", dealershipId).eq("assigned_to", userId);
      const tasks = () => supabase.from("sales_tasks").select("id", { count: "exact", head: true }).eq("dealership_id", dealershipId).eq("assigned_to", userId);
      const [profile, active, newLeads, sold, open, overdue, completed, leads, followups, goal] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email, phone, title").eq("id", userId).single(),
        customers().not("status", "in", "(sold,lost)"),
        customers().gte("created_at", start).lt("created_at", end),
        customers().eq("status", "sold").gte("updated_at", start).lt("updated_at", end),
        tasks().eq("status", "open"),
        tasks().eq("status", "open").lt("due_at", now),
        tasks().not("completed_at", "is", null).gte("completed_at", start).lt("completed_at", end),
        supabase.from("customers").select("id, first_name, last_name, status").eq("dealership_id", dealershipId).eq("assigned_to", userId).not("status", "in", "(sold,lost)").order("created_at", { ascending: false }).order("id").limit(20),
        supabase.from("sales_tasks").select("id, title, due_at, customer_id, customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("assigned_to", userId).eq("status", "open").order("due_at").order("id").limit(20),
        supabase.from("sales_goals").select("units").eq("dealership_id", dealershipId).eq("user_id", userId).eq("year", year).eq("month", month + 1).maybeSingle(),
      ]);
      for (const result of [profile, active, newLeads, sold, open, overdue, completed, leads, followups, goal]) if (result.error) throw result.error;
      // A missing count is not evidence of zero activity.
      for (const result of [active, newLeads, sold, open, overdue, completed]) if (result.count === null) throw new Error("Stats unavailable");
      return { profile: profile.data, active: active.count!, newLeads: newLeads.count!, sold: sold.count!, open: open.count!, overdue: overdue.count!, completed: completed.count!, leads: leads.data ?? [], followups: followups.data ?? [], goal: goal.data?.units ?? null };
    },
  });
}