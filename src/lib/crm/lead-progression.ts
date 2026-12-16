import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { LEAD_STATUSES } from "./queries";

/** Lead Progression list state. Every field is optional so existing links to Leads stay valid. */
export type LeadSearch = { view?: "board"; stage?: string; q?: string; rep?: string; overdue?: true };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function leadSearch(s: Record<string, unknown>): LeadSearch {
  const out: LeadSearch = {};
  if (s["view"] === "board") out.view = "board";
  const stage = s["stage"];
  if (typeof stage === "string" && (LEAD_STATUSES as readonly string[]).includes(stage)) out.stage = stage;
  const q = typeof s["q"] === "number" ? String(s["q"]) : s["q"];
  if (typeof q === "string" && q.trim()) out.q = q.slice(0, 100);
  const rep = s["rep"];
  if (typeof rep === "string" && (rep === "unassigned" || uuid.test(rep))) out.rep = rep;
  if (s["overdue"] === true) out.overdue = true;
  return out;
}

/** In-memory only: lets "Back to leads" restore the list the user left. Never persisted to the device. */
const last = new Map<string, LeadSearch>();
export const rememberLeadSearch = (key: string, s: LeadSearch) => { last.set(key, s); };
export const lastLeadSearch = (key: string): LeadSearch => last.get(key) ?? {};

export type LeadActivity = {
  /** Latest customer-authored message in a conversation linked to this lead, with that conversation's channel. */
  lastCustomer: { at: string; channel: string } | null;
  /** Latest assistant message in a linked conversation, or latest update of a linked assistant session. */
  lastAssistant: string | null;
  /** Latest staff reply logged in a linked conversation. Internal notes are not contact. */
  lastStaff: { at: string; channel: string } | null;
  next: { kind: "task" | "appointment"; title: string; at: string; overdue: boolean } | null;
  /** When the lead entered its current stage; null when no visible record proves it. */
  stageSince: string | null;
};
export type ProgressionRows = {
  customers: { id: string; status: string; created_at: string }[];
  conversations: { id: string; customer_id: string; channel: string }[];
  messages: { conversation_id: string; kind: string; created_at: string }[];
  sessions: { customer_id: string | null; updated_at: string }[];
  tasks: { customer_id: string | null; title: string; due_at: string }[];
  appointments: { customer_id: string; kind: string; starts_at: string }[];
  audits: { entity_id: string | null; created_at: string; details: unknown }[];
};
const later = (a: string, b: string | null | undefined) => !b || a > b;

/** Joins strictly by stable ids (customer, conversation); names, phones and emails are never used to match. */
export function summarizeLeads(d: ProgressionRows, now: number): Map<string, LeadActivity> {
  const out = new Map<string, LeadActivity>();
  const status = new Map<string, string>();
  for (const c of d.customers) {
    status.set(c.id, c.status);
    out.set(c.id, { lastCustomer: null, lastAssistant: null, lastStaff: null, next: null, stageSince: c.status === "new" ? c.created_at : null });
  }
  const conv = new Map(d.conversations.map((v) => [v.id, v]));
  for (const m of d.messages) {
    const v = conv.get(m.conversation_id);
    const a = v ? out.get(v.customer_id) : undefined;
    if (!v || !a) continue;
    if (m.kind === "customer" && later(m.created_at, a.lastCustomer?.at)) a.lastCustomer = { at: m.created_at, channel: v.channel };
    else if (m.kind === "staff" && later(m.created_at, a.lastStaff?.at)) a.lastStaff = { at: m.created_at, channel: v.channel };
    else if (m.kind === "dave" && later(m.created_at, a.lastAssistant)) a.lastAssistant = m.created_at;
  }
  for (const s of d.sessions) {
    const a = s.customer_id ? out.get(s.customer_id) : undefined;
    if (a && later(s.updated_at, a.lastAssistant)) a.lastAssistant = s.updated_at;
  }
  for (const t of d.tasks) {
    const a = t.customer_id ? out.get(t.customer_id) : undefined;
    if (a && (!a.next || t.due_at < a.next.at)) a.next = { kind: "task", title: t.title, at: t.due_at, overdue: new Date(t.due_at).getTime() < now };
  }
  for (const p of d.appointments) {
    const a = out.get(p.customer_id);
    if (!a || a.next?.kind === "task" || new Date(p.starts_at).getTime() < now) continue;
    if (!a.next || p.starts_at < a.next.at) a.next = { kind: "appointment", title: p.kind, at: p.starts_at, overdue: false };
  }
  const changed = new Map<string, string>();
  for (const e of d.audits) {
    const a = e.entity_id ? out.get(e.entity_id) : undefined;
    const pair = (e.details as { status?: unknown } | null)?.status;
    if (!a || !e.entity_id || !Array.isArray(pair) || pair[0] === pair[1] || pair[1] !== status.get(e.entity_id)) continue;
    if (later(e.created_at, changed.get(e.entity_id))) changed.set(e.entity_id, e.created_at);
  }
  for (const [id, at] of changed) { const a = out.get(id); if (a && later(at, a.stageSince)) a.stageSince = at; }
  return out;
}

export function elapsed(at: string, now: number): string {
  const min = Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  if (min < 1440) { const h = Math.floor(min / 60); return `${h} hr${h === 1 ? "" : "s"}`; }
  const dd = Math.floor(min / 1440); return `${dd} day${dd === 1 ? "" : "s"}`;
}

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
/** Reads every permitted row: continues until an empty page, so a response cap cannot silently drop leads or activity. */
export async function allRows<T>(read: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

/** All reads run as the signed-in user under existing row-level security: managers get the store, salespeople their own leads. */
export const leadProgressionQuery = (d: string) => queryOptions({
  queryKey: ["customers", d, "progression"],
  queryFn: async () => {
    const nowIso = new Date().toISOString();
    const [customers, conversations, messages, sessions, tasks, appointments, audits] = await Promise.all([
      allRows((a, b) => supabase.from("customers").select("id, first_name, last_name, phone, email, status, source, assigned_to, vehicle_id, created_at").eq("dealership_id", d).order("created_at", { ascending: false }).order("id").range(a, b)),
      allRows((a, b) => supabase.from("conversations").select("id, customer_id, channel").eq("dealership_id", d).order("id").range(a, b)),
      allRows((a, b) => supabase.from("conversation_messages").select("conversation_id, kind, created_at").eq("dealership_id", d).in("kind", ["customer", "staff", "dave"]).order("created_at", { ascending: false }).order("id").range(a, b)),
      allRows((a, b) => supabase.from("dave_sessions").select("customer_id, updated_at").eq("dealership_id", d).not("customer_id", "is", null).order("id").range(a, b)),
      allRows((a, b) => supabase.from("sales_tasks").select("customer_id, title, due_at").eq("dealership_id", d).eq("status", "open").not("customer_id", "is", null).order("due_at").order("id").range(a, b)),
      allRows((a, b) => supabase.from("appointments").select("customer_id, kind, starts_at").eq("dealership_id", d).eq("status", "scheduled").gte("starts_at", nowIso).order("starts_at").order("id").range(a, b)),
      allRows((a, b) => supabase.from("audit_events").select("entity_id, created_at, details").eq("dealership_id", d).eq("entity", "customers").eq("action", "customers.updated").order("created_at", { ascending: false }).order("id").range(a, b)),
    ]);
    const ids = [...new Set(customers.map((c) => c.vehicle_id).filter((v): v is string => !!v))];
    const vehicles = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await supabase.from("vehicles").select("id, year, make, model").eq("dealership_id", d).in("id", ids.slice(i, i + 200));
      if (error) throw new Error(error.message);
      for (const v of data ?? []) vehicles.set(v.id, [v.year, v.make, v.model].filter(Boolean).join(" "));
    }
    return { customers, vehicles, activity: summarizeLeads({ customers, conversations, messages, sessions, tasks, appointments, audits }, Date.now()) };
  },
});

/** One lead's full record. Conversations, sessions, tasks and history are selected by this lead's id inside this dealership only. */
export const leadRecordQuery = (d: string, customerId: string) => queryOptions({
  queryKey: ["lead-detail", customerId, "record", d],
  queryFn: async () => {
    const [convs, sess, appts, tasks, audits] = await Promise.all([
      supabase.from("conversations").select("id, channel, handler, status, created_at, last_message_at").eq("dealership_id", d).eq("customer_id", customerId).order("last_message_at", { ascending: false }).order("id"),
      supabase.from("dave_sessions").select("id, conversation_id, mode, created_at, updated_at").eq("dealership_id", d).eq("customer_id", customerId).order("updated_at", { ascending: false }).order("id"),
      supabase.from("appointments").select("id, kind, starts_at, status, notes, assigned_to").eq("dealership_id", d).eq("customer_id", customerId).order("starts_at", { ascending: false }).order("id"),
      supabase.from("sales_tasks").select("id, title, due_at, status, completed_at, assigned_to").eq("dealership_id", d).eq("customer_id", customerId).order("due_at", { ascending: false }).order("id"),
      supabase.from("audit_events").select("id, actor_id, created_at, details").eq("dealership_id", d).eq("entity", "customers").eq("action", "customers.updated").eq("entity_id", customerId).order("created_at", { ascending: false }).order("id"),
    ]);
    for (const r of [convs, sess, appts, tasks, audits]) if (r.error) throw new Error(r.error.message);
    const convIds = (convs.data ?? []).map((c) => c.id);
    // A session already attached to one of these conversations is the same chat; only unattached linked sessions add a transcript.
    const extra = (sess.data ?? []).filter((s) => !s.conversation_id || !convIds.includes(s.conversation_id));
    const [messages, sessionMessages] = await Promise.all([
      convIds.length ? allRows((a, b) => supabase.from("conversation_messages").select("id, conversation_id, kind, body, author_id, created_at").eq("dealership_id", d).in("conversation_id", convIds).order("created_at").order("id").range(a, b)) : Promise.resolve([]),
      extra.length ? allRows((a, b) => supabase.from("dave_session_messages").select("id, session_id, role, body, created_at").eq("dealership_id", d).in("session_id", extra.map((s) => s.id)).order("created_at").order("id").range(a, b)) : Promise.resolve([]),
    ]);
    return { conversations: convs.data ?? [], sessions: extra, appointments: appts.data ?? [], tasks: tasks.data ?? [], audits: audits.data ?? [], messages, sessionMessages };
  },
});
