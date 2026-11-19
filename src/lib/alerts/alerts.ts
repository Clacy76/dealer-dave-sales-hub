import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Alert = { id: string; kind: string; priority: string; title: string; body: string; link_path: string | null; entity: string | null; entity_id: string | null; event_at: string; read_at: string | null };

export const KIND_LABEL: Record<string, string> = {
  qr_scan: "Vehicle QR scans", dave_started: "D.A.I.V.E. conversations", lead: "New leads", customer_message: "Customer messages",
  handoff: "Handoff requests", handoff_escalation: "Unclaimed handoffs", appointment: "Appointments & test drives",
  followup_overdue: "Overdue follow-ups", deal_approval: "Deal approvals", manager_task: "Tasks from managers", stip_upload: "Stip uploads",
};
/** Kinds a rep may mute. Handoffs, escalations and deal approvals are high-priority and always delivered. */
export const MUTABLE = ["qr_scan", "dave_started", "lead", "customer_message", "appointment", "followup_overdue", "manager_task", "stip_upload"] as const;

export const FILTERS = { all: "All", unread: "Unread", handoffs: "Handoffs", leads: "Leads & chats", vehicles: "Vehicles", deals: "Deals & tasks" } as const;
export type Filter = keyof typeof FILTERS;
const GROUP: Record<string, Filter> = { handoff: "handoffs", handoff_escalation: "handoffs", lead: "leads", dave_started: "leads", customer_message: "leads", appointment: "leads", qr_scan: "vehicles", deal_approval: "deals", manager_task: "deals", followup_overdue: "deals", stip_upload: "deals" };
export const matches = (a: Pick<Alert, "kind" | "read_at">, f: Filter) => f === "all" || (f === "unread" ? !a.read_at : GROUP[a.kind] === f);
export const badgeText = (n: number) => (n <= 0 ? "" : n > 99 ? "99+" : String(n));

/** Lock-screen text never includes customer names or message content. */
export const lockScreenText = (a: Pick<Alert, "kind">) => `DealerIQ: ${KIND_LABEL[a.kind] ?? "New alert"}`;

export const alertsQuery = (dealershipId: string) => queryOptions({
  queryKey: ["alerts", dealershipId],
  refetchInterval: 10000,
  queryFn: async () => {
    await supabase.rpc("alerts_sweep", { _d: dealershipId });
    const [list, unread] = await Promise.all([
      supabase.from("notifications").select("id,kind,priority,title,body,link_path,entity,entity_id,event_at,read_at").eq("dealership_id", dealershipId).order("created_at", { ascending: false }).limit(100),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("dealership_id", dealershipId).is("read_at", null),
    ]);
    if (list.error) throw list.error; if (unread.error) throw unread.error;
    return { items: (list.data ?? []) as Alert[], unread: unread.count ?? 0 };
  },
});
