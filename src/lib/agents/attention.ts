export type AttentionTier = "critical" | "overdue" | "routine";
type Scoped = { id: string; dealership_id: string; assigned_to: string | null };
export type AttentionTask = Scoped & { status: string; title: string; due_at: string; customer_id: string | null; customer: { dealership_id: string; first_name: string; last_name: string | null } | null };
export type AttentionConversation = Scoped & { status: string; handoff_status: string; handler: string; handoff_reason: string | null; handoff_sla_due_at: string | null; handoff_requested_at: string | null; customer_id: string; customer: { dealership_id: string; first_name: string; last_name: string | null; source: string } | null };
export type AttentionAppointment = Scoped & { status: string; kind: string; starts_at: string; ends_at: string; customer_id: string; customer: AttentionTask["customer"]; vehicle: { dealership_id: string; year: number | null; make: string | null; model: string | null } | null };
export type AttentionPost = { id: string; dealership_id: string; author_id: string; status: string; title: string; scheduled_for: string | null; channel: string };
export type AttentionItem = { key: string; id: string; kind: "task" | "handoff" | "appointment" | "post"; tier: AttentionTier; title: string; reason: string; due: string; customerId: string | null; context: string; assignedTo: string | null };
export type AttentionRecords = { tasks: AttentionTask[]; conversations: AttentionConversation[]; appointments: AttentionAppointment[]; posts: AttentionPost[] };
export type AttentionHandoff = { conversation_id: string; customer_first_name: string; reason: string | null; status: string; requested_at: string | null; sla_due_at: string | null; claimed_by: string | null };
export function mergeAuthorizedHandoffs(items: AttentionItem[], queue: AttentionHandoff[]): AttentionItem[] {
  const merged = new Map(items.map(item => [item.key, item]));
  for (const h of queue) {
    const due = h.sla_due_at ?? h.requested_at;
    const key = `handoff:${h.conversation_id}`;
    if (merged.has(key) || !["requested", "claimed"].includes(h.status) || !due) continue;
    merged.set(key, { key, id: h.conversation_id, kind: "handoff", tier: "critical", title: h.status === "claimed" ? "Handoff needs acknowledgement" : "Customer requesting a person", reason: h.reason || "Authorized handoff remains unresolved", due, customerId: null, context: h.customer_first_name || "Customer", assignedTo: h.claimed_by });
  }
  return [...merged.values()].sort((a,b) => rank[a.tier]-rank[b.tier] || Date.parse(a.due)-Date.parse(b.due) || a.key.localeCompare(b.key));
}
const rank = { critical: 0, overdue: 1, routine: 2 };
export function buildAttention(records: AttentionRecords, scope: { dealershipId: string; userId: string; manager: boolean }, now: number): AttentionItem[] {
  const items = new Map<string, AttentionItem>();
  const personal = (r: Scoped) => r.dealership_id === scope.dealershipId && (scope.manager || r.assigned_to === scope.userId);
  const customer = (r: AttentionTask["customer"]) => r?.dealership_id === scope.dealershipId ? [r.first_name, r.last_name].filter(Boolean).join(" ") : "Customer details unavailable";
  const add = (item: AttentionItem) => items.set(item.key, item);
  for (const t of records.tasks) {
    const due = Date.parse(t.due_at);
    if (!personal(t) || t.status !== "open" || !Number.isFinite(due) || due > now + 86400000) continue;
    add({ key: `task:${t.id}`, id: t.id, kind: "task", tier: due < now ? "overdue" : "routine", title: t.title, reason: due < now ? "Open task is overdue" : "Open task due within 24 hours", due: t.due_at, customerId: t.customer?.dealership_id === scope.dealershipId ? t.customer_id : null, context: t.customer_id ? customer(t.customer) : "Workspace task", assignedTo: t.assigned_to });
  }
  for (const c of records.conversations) {
    if (c.dealership_id !== scope.dealershipId || (!scope.manager && c.assigned_to !== scope.userId && c.assigned_to !== null) || c.status === "closed" || !["requested", "claimed"].includes(c.handoff_status) || c.customer?.dealership_id !== scope.dealershipId || (c.handler !== "dave" && c.customer.source !== "dave")) continue;
    const due = c.handoff_sla_due_at ?? c.handoff_requested_at;
    if (!due) continue;
    add({ key: `handoff:${c.id}`, id: c.id, kind: "handoff", tier: "critical", title: c.handoff_status === "claimed" ? "Dave handoff needs acknowledgement" : "Customer requesting a person", reason: c.handoff_reason || "Dave customer handoff remains unresolved", due, customerId: c.customer_id, context: customer(c.customer), assignedTo: c.assigned_to });
  }
  for (const a of records.appointments) {
    const starts = Date.parse(a.starts_at), ends = Date.parse(a.ends_at);
    if (!personal(a) || a.status !== "scheduled" || a.kind !== "test_drive" || !Number.isFinite(starts) || !Number.isFinite(ends) || starts > now + 86400000) continue;
    const car = a.vehicle?.dealership_id === scope.dealershipId ? [a.vehicle.year, a.vehicle.make, a.vehicle.model].filter(Boolean).join(" ") : "";
    add({ key: `appointment:${a.id}`, id: a.id, kind: "appointment", tier: ends < now ? "overdue" : "routine", title: "Scheduled test drive", reason: ends < now ? "Past test drive still marked scheduled — review outcome" : "Upcoming test drive — review appointment; confirmation is not tracked", due: a.starts_at, customerId: a.customer?.dealership_id === scope.dealershipId ? a.customer_id : null, context: [customer(a.customer), car].filter(Boolean).join(" · "), assignedTo: a.assigned_to });
  }
  for (const p of records.posts) {
    if (p.dealership_id !== scope.dealershipId || (!scope.manager && p.author_id !== scope.userId) || p.status !== "submitted" || !p.scheduled_for || !Number.isFinite(Date.parse(p.scheduled_for))) continue;
    add({ key: `post:${p.id}`, id: p.id, kind: "post", tier: Date.parse(p.scheduled_for) < now ? "overdue" : "routine", title: p.title || "Scheduled social post review", reason: "Actual scheduled post awaiting approval — nothing has been published", due: p.scheduled_for, customerId: null, context: p.channel, assignedTo: p.author_id });
  }
  return [...items.values()].sort((a, b) => rank[a.tier] - rank[b.tier] || Date.parse(a.due) - Date.parse(b.due) || a.key.localeCompare(b.key));
}