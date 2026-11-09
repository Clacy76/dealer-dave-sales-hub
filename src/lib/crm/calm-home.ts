// Calm home: one item, one button. Built on focusQueue so priorities stay identical. Pure and tested.
import { focusQueue, type FocusInput } from "./focus";
export type CalmItem = { key: string; tone: "urgent" | "normal" | "done"; title: string; detail: string; cta: { label: string; to: "/c/$dealershipId/handoffs" | "/d/$dealershipId/conversations" | "/c/$dealershipId/workspace" | "/d/$dealershipId/leads" } | null };
const CTA: Record<string, CalmItem["cta"]> = {
  handoff_overdue: { label: "Open handoffs", to: "/c/$dealershipId/handoffs" }, handoff_waiting: { label: "Open handoffs", to: "/c/$dealershipId/handoffs" },
  handoff_ack: { label: "Open handoffs", to: "/c/$dealershipId/handoffs" }, task_overdue: { label: "Open follow-ups", to: "/c/$dealershipId/workspace" },
  appt_soon: { label: "See appointment", to: "/c/$dealershipId/workspace" }, unread: { label: "Open messages", to: "/d/$dealershipId/conversations" },
  task_today: { label: "Open follow-ups", to: "/c/$dealershipId/workspace" }, clear: { label: "Browse my leads", to: "/d/$dealershipId/leads" },
};
export function calmPick(f: FocusInput): CalmItem {
  const top = focusQueue(f)[0]!;
  // Red is reserved for genuinely overdue items; everything else stays neutral.
  return { key: top.key, tone: top.urgency === "overdue" ? "urgent" : top.urgency === "done" ? "done" : "normal", title: top.title, detail: top.detail, cta: CTA[top.key] ?? null };
}
