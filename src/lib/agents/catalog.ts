// Client-safe list of in-app AI Workforce agents. Server re-checks access; desk is manager/owner only (also enforced by RLS).
import { isDealerManager } from "@/lib/team/roles";

export type AgentId = "sales" | "bdc" | "desk";
export type FocusType = "general" | "lead" | "conversation" | "vehicle" | "appointment" | "deal";
export const AGENTS: { id: AgentId; name: string; title: string; blurb: string; staffOnly: boolean }[] = [
  { id: "sales", name: "Closer", title: "Sales Copilot", blurb: "Scripts, objections, follow-up and next steps.", staffOnly: false },
  { id: "bdc", name: "Relay", title: "BDC Agent", blurb: "Lead response, appointment setting and show rates.", staffOnly: false },
  { id: "desk", name: "Desk", title: "Desk Manager", blurb: "Deal structure review and pencil strategy.", staffOnly: true },
];
export function agentsForRoles(roles: string[]) {
  const staff = isDealerManager(roles);
  return AGENTS.filter((a) => !a.staffOnly || staff);
}
export type Proposal =
  | { type: "task"; title: string; due_at: string; status?: "pending" | "done" | "failed" | "dismissed"; result?: string }
  | { type: "appointment"; starts_at: string; minutes: number; kind: "test_drive" | "visit" | "delivery" | "phone"; notes: string; status?: "pending" | "done" | "failed" | "dismissed"; result?: string }
  | { type: "note"; body: string; status?: "pending" | "done" | "failed" | "dismissed"; result?: string };

/** Validates model-proposed actions; drops anything malformed. Pure, tested. */
export function sanitizeProposals(raw: unknown, focus: { hasCustomer: boolean; hasConversation: boolean }): Proposal[] {
  if (!Array.isArray(raw)) return [];
  const out: Proposal[] = [];
  for (const p of raw.slice(0, 3)) {
    if (!p || typeof p !== "object") continue;
    const o = p as { type?: unknown; title?: unknown; due_at?: unknown; starts_at?: unknown; kind?: unknown; minutes?: unknown; notes?: unknown; body?: unknown };
    if (o.type === "task" && typeof o.title === "string" && !isNaN(Date.parse(String(o.due_at))))
      out.push({ type: "task", title: o.title.slice(0, 200), due_at: new Date(String(o.due_at)).toISOString(), status: "pending" });
    else if (o.type === "appointment" && focus.hasCustomer && !isNaN(Date.parse(String(o.starts_at))) && ["test_drive", "visit", "delivery", "phone"].includes(String(o.kind)))
      out.push({ type: "appointment", starts_at: new Date(String(o.starts_at)).toISOString(), minutes: Math.min(240, Math.max(15, Number(o.minutes) || 30)), kind: o.kind as "visit", notes: String(o.notes ?? "").slice(0, 900), status: "pending" });
    else if (o.type === "note" && focus.hasConversation && typeof o.body === "string" && o.body.trim())
      out.push({ type: "note", body: o.body.slice(0, 2000), status: "pending" });
  }
  return out;
}
