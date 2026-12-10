import type { DealershipRole } from "@/lib/modules";
import { isDealerManager, isDealerOwner } from "@/lib/team/roles";

export type ViewAs = "owner" | "manager" | "salesperson";
export const VIEW_LABEL: Record<ViewAs, string> = { owner: "Owner view", manager: "Manager view", salesperson: "Salesperson view" };

/** Views a user may preview: never above their own verified dealership role. */
export function viewOptions(roles: readonly DealershipRole[]): ViewAs[] {
  if (isDealerOwner(roles)) return ["owner", "manager", "salesperson"];
  if (isDealerManager(roles)) return ["manager", "salesperson"];
  return ["salesperson"];
}

/** What a chosen view shows. Previewing is read-only filtering on top of RLS; it never adds access. */
export function viewScope(roles: readonly DealershipRole[], view: ViewAs, me: string, previewUser: string | null) {
  const allowed = viewOptions(roles);
  const v = allowed.includes(view) ? view : allowed[0]!;
  const storeWide = v !== "salesperson";
  const canPickPerson = !storeWide && allowed.length > 1;
  return { view: v, storeWide, filterUser: storeWide ? null : canPickPerson ? (previewUser ?? me) : me, canEditGoals: storeWide, canPickPerson };
}

/** Parse a goal entry: blank clears, otherwise 0–10000 in half units. */
export function parseGoal(s: string): number | null | "invalid" {
  const t = s.trim(); if (!t) return null;
  const n = Number(t); if (!Number.isFinite(n) || n < 0 || n > 10000 || Math.round(n * 2) !== n * 2) return "invalid";
  return n;
}
