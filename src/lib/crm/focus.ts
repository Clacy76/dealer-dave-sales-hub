// "What needs me now?" — picks ONE prioritized next action from real, permission-scoped counts. Pure and tested.
export type Urgency = "overdue" | "due" | "info" | "done";
export type FocusInput = {
  overdueHandoffs: number; waitingHandoffs: number; toAcknowledge: number;
  overdueTasks: number; apptsNext2h: number; unread: number; dueTodayTasks: number;
};
export type FocusItem = { key: string; urgency: Urgency; title: string; detail: string; target: string };
const s = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
export function focusQueue(f: FocusInput): FocusItem[] {
  const q: FocusItem[] = [];
  if (f.overdueHandoffs) q.push({ key: "handoff_overdue", urgency: "overdue", title: "Claim the overdue handoff", detail: `${s(f.overdueHandoffs, "customer")} waited past the reply target`, target: "panel-handoffs" });
  else if (f.waitingHandoffs) q.push({ key: "handoff_waiting", urgency: "due", title: "Claim the waiting handoff", detail: `${s(f.waitingHandoffs, "customer")} asked for a person`, target: "panel-handoffs" });
  if (f.toAcknowledge) q.push({ key: "handoff_ack", urgency: "due", title: "Acknowledge your claimed handoff", detail: `${s(f.toAcknowledge, "handoff")} claimed, not yet acknowledged`, target: "panel-handoffs" });
  if (f.overdueTasks) q.push({ key: "task_overdue", urgency: "overdue", title: "Do your overdue follow-up", detail: `${s(f.overdueTasks, "follow-up")} past due`, target: "panel-today" });
  if (f.apptsNext2h) q.push({ key: "appt_soon", urgency: "due", title: "Prep for your next appointment", detail: `${s(f.apptsNext2h, "appointment")} in the next 2 hours`, target: "panel-today" });
  if (f.unread) q.push({ key: "unread", urgency: "info", title: "Reply to unread conversations", detail: `${s(f.unread, "conversation")} unread`, target: "panel-today" });
  if (f.dueTodayTasks) q.push({ key: "task_today", urgency: "info", title: "Work today's follow-ups", detail: `${s(f.dueTodayTasks, "follow-up")} due later today`, target: "panel-today" });
  if (!q.length) q.push({ key: "clear", urgency: "done", title: "You're caught up", detail: "Nothing urgent right now — pick a lead to spotlight", target: "panel-leads" });
  return q;
}

/** Saved card order with unknown ids dropped and new cards appended in default position. */
export function applyOrder(defaults: string[], saved: unknown): string[] {
  const s = Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string" && defaults.includes(x)) : [];
  return [...new Set([...s, ...defaults])];
}
export function move(order: string[], id: string, dir: -1 | 1): string[] {
  const i = order.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const n = [...order]; const t = n[i]!; n[i] = n[j]!; n[j] = t; return n;
}
export type Layout = { landing: "focus" | "full"; main: string[]; side: string[] };
export const layoutKey = (userId: string) => `dq:myday-layout:v1:${userId}`;
export function readLayout(raw: string | null, mainDefaults: string[], sideDefaults: string[]): Layout {
  let v: Record<string, unknown> = {};
  try { const p = raw ? JSON.parse(raw) : {}; if (p && typeof p === "object" && !Array.isArray(p)) v = p; } catch { /* ignore */ }
  return { landing: v["landing"] === "full" ? "full" : "focus", main: applyOrder(mainDefaults, v["main"]), side: applyOrder(sideDefaults, v["side"]) };
}
