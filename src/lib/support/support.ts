import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

/** Dealership support tickets. Every rule here is display or pre-check only; the database functions are the authority. */
export const CATEGORIES = { login_access: "Login & access", inventory_feeds: "Inventory & feeds", leads_crm: "Leads & CRM", printing_qr: "Printing & QR codes", dave_assistant: "D.A.V.E. assistant", billing_account: "Billing & account", other: "Something else" } as const;
export const PRIORITIES = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" } as const;
export const STATUSES = { open: "Open", in_progress: "In Progress", resolved: "Resolved" } as const;
export type Category = keyof typeof CATEGORIES;
export type Priority = keyof typeof PRIORITIES;
export type Status = keyof typeof STATUSES;
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

export const ticketInput = z.object({
  subject: z.string().trim().min(3, "Add a short subject (at least 3 characters).").max(140, "Keep the subject under 140 characters."),
  category: z.enum(keys(CATEGORIES)),
  priority: z.enum(keys(PRIORITIES)),
  description: z.string().trim().min(10, "Describe what happened (at least 10 characters).").max(4000, "Keep the description under 4,000 characters."),
});
export const replyInput = z.string().trim().min(1, "Write a reply first.").max(4000, "Keep the reply under 4,000 characters.");

export const ticketLabel = (n: number) => `DIQ-${n}`;
export const isUrgentActive = (t: { priority: string; status: string }) => t.priority === "urgent" && t.status !== "resolved";
export const label = <T extends Record<string, string>>(map: T, key: string) => (map as Record<string, string>)[key] ?? key;
/** Status buttons offered to DealerIQ support for a ticket in the given status. */
export function statusActions(status: string): { to: Status; label: string }[] {
  if (status === "resolved") return [{ to: "open", label: "Reopen" }];
  if (status === "in_progress") return [{ to: "open", label: "Open" }, { to: "resolved", label: "Resolved" }];
  return [{ to: "in_progress", label: "In Progress" }, { to: "resolved", label: "Resolved" }];
}
export const supportError = (m: string) =>
  /two-step/i.test(m) ? "Two-step verification is required for support tickets in this session."
  : /membership required/i.test(m) ? "Only active members of this dealership can report an issue here."
  : /not available/i.test(m) ? "That ticket isn't available to your account."
  : /Invalid/i.test(m) ? "Please check the details and try again."
  : "That didn't go through. Nothing was saved — please try again.";
export const when = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export type TicketRow = { id: string; ticket_number: number; subject: string; category: string; priority: string; status: string; created_at: string; last_activity_at: string; unread: number };
export type QueueRow = TicketRow & { dealership_id: string; dealership_name: string; reporter_name: string | null; reporter_email: string | null; urgent_active: boolean };
export type Queue = { active: number; urgent_active: number; matching: number; stores: { id: string; name: string }[]; items: QueueRow[] };
export type ThreadMessage = { id: string; kind: "reply" | "status"; from_staff: boolean; body: string; created_at: string; mine: boolean; author: string };
export type Thread = { viewer: "staff" | "reporter"; is_reporter: boolean; messages: ThreadMessage[]; ticket: Omit<TicketRow, "unread"> & { description: string; resolved_at: string | null; dealership_id: string; dealership_name: string | null; reporter_name: string | null; reporter_email: string | null } };
export type SupportAlert = { id: string; ticket_id: string; kind: string; priority: string; title: string; body: string; created_at: string; read_at: string | null };
export type QueueFilters = { status: "active" | Status | "all"; priority: Priority | "all"; store: string };

export const myTicketsQuery = (userId: string, dealershipId: string) => queryOptions({
  queryKey: ["support", userId, "mine", dealershipId],
  queryFn: async () => { const { data, error } = await supabase.rpc("support_my_tickets", { _dealership_id: dealershipId }); if (error) throw error; return data as unknown as TicketRow[]; },
});
export const queueQuery = (userId: string, f: QueueFilters) => queryOptions({
  queryKey: ["support", userId, "queue", f.status, f.priority, f.store],
  retry: false,
  placeholderData: keepPreviousData,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("support_ticket_queue", { ...(f.status !== "all" ? { _status: f.status } : {}), ...(f.priority !== "all" ? { _priority: f.priority } : {}), ...(f.store !== "all" ? { _dealership_id: f.store } : {}) });
    if (error) throw error; return data as unknown as Queue;
  },
});
export const threadQuery = (userId: string, ticketId: string) => queryOptions({
  queryKey: ["support", userId, "thread", ticketId],
  retry: false,
  queryFn: async () => { const { data, error } = await supabase.rpc("support_ticket_thread", { _ticket_id: ticketId }); if (error) throw error; return data as unknown as Thread; },
});
/** Unread alerts for this person. Stored in the database, so anything that arrived while signed out is waiting here. */
export const supportAlertsQuery = (userId: string, audience: "staff" | "reporter", dealershipId?: string) => queryOptions({
  queryKey: ["support", userId, "alerts", audience, dealershipId ?? "all"],
  refetchInterval: 30_000,
  queryFn: async () => {
    let q = supabase.from("support_alerts").select("id,ticket_id,kind,priority,title,body,created_at,read_at", { count: "exact" }).eq("user_id", userId).eq("audience", audience).is("read_at", null);
    if (dealershipId) q = q.eq("dealership_id", dealershipId);
    const { data, error, count } = await q.order("created_at", { ascending: false }).limit(20);
    if (error) throw error;
    return { unread: count ?? 0, urgent: (data ?? []).some((a) => a.priority === "urgent"), items: (data ?? []) as SupportAlert[] };
  },
});
