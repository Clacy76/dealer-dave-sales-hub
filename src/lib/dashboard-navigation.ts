import type { DealershipRole } from "./modules";
import { inventoryOnly } from "./workspace-access";
import { isDealerStaff } from "./team/roles";

type Membership = { dealership_id: string; role: DealershipRole };
export function dashboardPath(memberships: Membership[], preferredId?: string | null, platformAdmin = false): string {
  const ids = [...new Set(memberships.map((m) => m.dealership_id))].sort();
  const id = preferredId && ids.includes(preferredId) ? preferredId : ids[0];
  if (!id) return platformAdmin ? "/admin" : "/app";
  if (inventoryOnly(memberships.filter(m => m.dealership_id === id).map(m => m.role))) return `/d/${id}/inventory-manager`;
  const staff = memberships.some((m) => m.dealership_id === id && isDealerStaff([m.role]));
  return staff ? `/d/${id}` : `/c/${id}/leads`;
}
export function safeDashboardNext(next?: string): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  if (["/auth", "/dashboard", "/app", "/"].includes(next.split(/[?#]/)[0] ?? "")) return null;
  return next;
}
export const workspaceKey = (userId: string) => `diq-dashboard-dealer:${userId}`;