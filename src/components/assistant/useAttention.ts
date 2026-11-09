import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { buildAttention, mergeAuthorizedHandoffs } from "@/lib/agents/attention";
export function useAttention(dealershipId: string) {
  const { user } = useAuth();
  return useQuery({ queryKey: ["assistant-attention", dealershipId, user?.id], enabled: Boolean(user), refetchInterval: 5000, refetchOnWindowFocus: "always", staleTime: 0,
    queryFn: async ({ signal }) => {
      if (!user) throw new Error("Sign in required");
      const permission = await supabase.rpc("has_dealership_role", { _user_id: user.id, _dealership_id: dealershipId, _roles: ["owner", "sales_manager", "consultant"] }).abortSignal(signal);
      if (permission.error || !permission.data) throw new Error("Assistant access unavailable");
      const authority = await supabase.rpc("has_dealership_role", { _user_id: user.id, _dealership_id: dealershipId, _roles: ["owner", "sales_manager"] }).abortSignal(signal);
      if (authority.error) throw authority.error;
      const manager = authority.data === true;
      let tasks = supabase.from("sales_tasks").select("id, dealership_id, assigned_to, status, title, due_at, customer_id, customer:customers(dealership_id, first_name, last_name)").eq("dealership_id", dealershipId).eq("status", "open").lte("due_at", new Date(Date.now()+86400000).toISOString()).order("due_at");
      let conversations = supabase.from("conversations").select("id, dealership_id, assigned_to, status, handoff_status, handler, handoff_reason, handoff_sla_due_at, handoff_requested_at, customer_id, customer:customers(dealership_id, first_name, last_name, source)").eq("dealership_id", dealershipId).in("handoff_status", ["requested", "claimed"]).neq("status", "closed").order("handoff_requested_at");
      let appointments = supabase.from("appointments").select("id, dealership_id, assigned_to, status, kind, starts_at, ends_at, customer_id, customer:customers(dealership_id, first_name, last_name), vehicle:vehicles(dealership_id, year, make, model)").eq("dealership_id", dealershipId).eq("status", "scheduled").eq("kind", "test_drive").lte("starts_at", new Date(Date.now()+86400000).toISOString()).order("starts_at");
      let posts = supabase.from("marketing_posts").select("id, dealership_id, author_id, status, title, scheduled_for, channel").eq("dealership_id", dealershipId).eq("status", "submitted").not("scheduled_for", "is", null).order("scheduled_for");
      if (!manager) { tasks = tasks.eq("assigned_to", user.id); appointments = appointments.eq("assigned_to", user.id); posts = posts.eq("author_id", user.id); conversations = conversations.or(`assigned_to.eq.${user.id},assigned_to.is.null`); }
      const [t,c,a,p,h] = await Promise.all([tasks.limit(501).abortSignal(signal), conversations.limit(501).abortSignal(signal), appointments.limit(501).abortSignal(signal), posts.limit(501).abortSignal(signal), supabase.rpc("handoff_queue", { _dealership_id: dealershipId }).abortSignal(signal)]);
      for (const r of [t,c,a,p,h]) if (r.error) throw r.error;
      const records = { tasks: t.data ?? [], conversations: c.data ?? [], appointments: a.data ?? [], posts: p.data ?? [] };
      return { items: mergeAuthorizedHandoffs(buildAttention(records, { dealershipId, userId: user.id, manager }, Date.now()), h.data ?? []), manager, limited: Object.values(records).some(rows => rows.length === 501), checkedAt: Date.now() };
    }
  });
}