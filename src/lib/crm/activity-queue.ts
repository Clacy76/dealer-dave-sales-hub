// One "Customer Activity" stream: handoff queue rows + alerts, with handoff alerts folded into their handoff. Pure and tested.
export type HandoffRow = { conversation_id: string; customer_first_name: string | null; reason: string | null; status: string; requested_at: string | null; sla_due_at: string | null; claimed_by: string | null; ack_at: string | null };
export type AlertRow = { id: string; kind: string; priority: string; title: string; body: string; link_path: string | null; entity_id: string | null; event_at: string; read_at: string | null };
export type ActivityKind = "handoff" | "message" | "lead" | "other";
export type ActivityItem = {
  key: string; kind: ActivityKind; rank: number; at: string; title: string; detail: string; unread: boolean; urgent: boolean;
  action: { type: "claim"; conversationId: string } | { type: "ack"; conversationId: string } | { type: "open"; alertId: string; link: string | null };
};
const HANDOFF_KINDS = new Set(["handoff", "handoff_escalation"]);
const KIND_OF: Record<string, ActivityKind> = { customer_message: "message", dave_started: "message", lead: "lead", appointment: "lead", qr_scan: "other" };

export function mergeActivity(queue: HandoffRow[], alerts: AlertRow[], me: string, now: number): ActivityItem[] {
  const out: ActivityItem[] = [];
  const live = new Set<string>();
  for (const h of queue) {
    const mineToAck = h.status === "claimed" && h.claimed_by === me && !h.ack_at;
    if (h.status !== "requested" && !mineToAck) continue;
    live.add(h.conversation_id);
    const overdue = h.status === "requested" && !!h.sla_due_at && new Date(h.sla_due_at).getTime() < now;
    out.push({
      key: `h:${h.conversation_id}`, kind: "handoff", rank: overdue ? 0 : h.status === "requested" ? 1 : 2, at: h.requested_at ?? new Date(now).toISOString(),
      title: mineToAck ? `Acknowledge ${h.customer_first_name ?? "customer"}` : `${h.customer_first_name ?? "A customer"} asked for a person`,
      detail: h.reason || (overdue ? "Past the reply target" : "Waiting for a salesperson"), unread: true, urgent: overdue,
      action: mineToAck ? { type: "ack", conversationId: h.conversation_id } : { type: "claim", conversationId: h.conversation_id },
    });
  }
  const seen = new Set<string>();
  for (const a of alerts) {
    // A handoff is one activity: its alert copies are hidden while the handoff is actionable, and resolved handoff alerts are noise.
    if (HANDOFF_KINDS.has(a.kind)) continue;
    const dedupe = `${a.kind}:${a.entity_id ?? a.id}`;
    if (seen.has(dedupe)) continue; seen.add(dedupe);
    if (a.entity_id && live.has(a.entity_id) && a.kind === "customer_message") continue;
    out.push({
      key: `a:${a.id}`, kind: KIND_OF[a.kind] ?? "other", rank: !a.read_at ? (a.priority === "high" ? 3 : 4) : 5, at: a.event_at,
      title: a.title, detail: a.body, unread: !a.read_at, urgent: false, action: { type: "open", alertId: a.id, link: a.link_path },
    });
  }
  return out.sort((x, y) => x.rank - y.rank || y.at.localeCompare(x.at));
}
export const needsMe = (items: ActivityItem[]) => items.filter((i) => i.unread).length;
