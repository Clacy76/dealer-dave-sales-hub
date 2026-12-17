import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { APPOINTMENT_KINDS, type AppointmentKind } from "@/lib/calendar/week";

export type MyPlanItem = { id: string; text: string; done: boolean };
export type MyPlanFacts = {
  appointments: { id: string; starts_at: string; kind: string; customer: string }[];
  tasks: { id: string; title: string; due_at: string | null; customer: string | null }[];
  newLeads: { id: string; name: string }[];
  targets: { id: string; label: string; quantity: number }[];
};

/** Builds the day's list only from records the person already has; checked items stay checked when the list is rebuilt. */
export function buildMyPlan(f: MyPlanFacts, now: Date, previous: readonly MyPlanItem[] = []): MyPlanItem[] {
  const done = new Set(previous.filter((p) => p.done).map((p) => p.id));
  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const items: Omit<MyPlanItem, "done">[] = [
    ...[...f.appointments].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((a) => ({ id: `appt:${a.id}`, text: `${time(a.starts_at)} · ${APPOINTMENT_KINDS[a.kind as AppointmentKind] ?? "Appointment"} with ${a.customer}. Confirm it and be ready.` })),
    ...[...f.tasks].sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? "")).map((t) => ({ id: `task:${t.id}`, text: `${t.due_at && new Date(t.due_at) < now ? "Overdue follow-up" : "Follow-up due today"}: ${t.title}${t.customer ? ` (${t.customer})` : ""}` })),
    ...f.newLeads.map((l) => ({ id: `lead:${l.id}`, text: `Make first contact with ${l.name}` })),
    ...f.targets.map((t) => ({ id: `target:${t.id}`, text: `Manager's target: ${t.quantity} ${t.label}` })),
  ];
  return items.slice(0, 60).map((i) => ({ ...i, done: done.has(i.id) }));
}

const name = (c: { first_name: string | null; last_name: string | null } | null) => [c?.first_name, c?.last_name].filter(Boolean).join(" ") || "Customer";

/** Reads today's real work for the signed-in person under their own access. */
export async function readMyPlanFacts(dealershipId: string, me: string, targets: MyPlanFacts["targets"]): Promise<MyPlanFacts> {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start.getTime() + 86_400_000);
  const [appts, tasks, leads] = await Promise.all([
    supabase.from("appointments").select("id, starts_at, kind, customer:customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("assigned_to", me).eq("status", "scheduled").gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()).order("starts_at").limit(25),
    supabase.from("sales_tasks").select("id, title, due_at, customer:customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("assigned_to", me).eq("status", "open").lt("due_at", end.toISOString()).order("due_at").limit(20),
    supabase.from("customers").select("id, first_name, last_name").eq("dealership_id", dealershipId).eq("assigned_to", me).eq("status", "new").order("created_at", { ascending: false }).limit(10),
  ]);
  if (appts.error) throw appts.error;
  if (tasks.error) throw tasks.error;
  if (leads.error) throw leads.error;
  return {
    appointments: appts.data.map((a) => ({ id: a.id, starts_at: a.starts_at, kind: a.kind, customer: name(a.customer) })),
    tasks: tasks.data.map((t) => ({ id: t.id, title: t.title, due_at: t.due_at, customer: t.customer ? name(t.customer) : null })),
    newLeads: leads.data.map((l) => ({ id: l.id, name: name(l) })),
    targets,
  };
}

export const myPlanQuery = (dealershipId: string, me: string, day: string) => queryOptions({
  queryKey: ["my-game-plan", dealershipId, me, day],
  queryFn: async () => {
    const { data, error } = await supabase.from("my_game_plans").select("items, generated_at").eq("dealership_id", dealershipId).eq("user_id", me).eq("day", day).maybeSingle();
    if (error) throw error;
    return data ? { items: (data.items ?? []) as MyPlanItem[], generated_at: data.generated_at } : null;
  },
});

export async function saveMyPlan(dealershipId: string, me: string, day: string, items: MyPlanItem[], regenerated: boolean) {
  const { error } = await supabase.from("my_game_plans").upsert({ dealership_id: dealershipId, user_id: me, day, items, ...(regenerated ? { generated_at: new Date().toISOString() } : {}) }, { onConflict: "user_id,dealership_id,day" });
  if (error) throw error;
}
