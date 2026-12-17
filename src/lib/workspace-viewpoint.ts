import { isDealerManager, isDealerStaff } from "@/lib/team/roles";
import { viewOptions } from "@/lib/tower/view-as";
import type { DealershipRole } from "@/lib/modules";

/**
 * The viewpoint a person deliberately works in at one dealership. It is presentation only: it chooses which
 * navigation and dashboard filter are shown, never what the database allows, and it can only be one of the
 * viewpoints the person's live roles at that dealership authorize.
 */
export type Viewpoint = "owner" | "manager" | "salesperson" | "inventory" | "platform";
export const VIEWPOINT_LABEL: Record<Viewpoint, string> = { owner: "Owner", manager: "Manager", salesperson: "Salesperson", inventory: "Inventory", platform: "Platform administrator" };
const ALL: readonly Viewpoint[] = ["owner", "manager", "salesperson", "inventory", "platform"];

/** Viewpoints these verified roles may choose, highest first. A viewpoint above the person's own role is never offered. */
export function allowedViewpoints(roles: readonly string[], platformAdmin = false): Viewpoint[] {
  if (!roles.length) return platformAdmin ? ["platform", "salesperson"] : [];
  if (isDealerManager(roles)) return viewOptions(roles as readonly DealershipRole[]);
  const out: Viewpoint[] = [];
  if (isDealerStaff(roles)) out.push("inventory");
  if (roles.includes("consultant")) out.push("salesperson");
  return out;
}
/** The explicit choice when it is still authorized; otherwise the person's own highest viewpoint. The page address is never an input. */
export function resolveViewpoint(stored: Viewpoint | null, allowed: readonly Viewpoint[]): Viewpoint | null {
  return stored && allowed.includes(stored) ? stored : allowed[0] ?? null;
}
export const isManagementView = (v: Viewpoint | null) => v !== null && v !== "salesperson";

const PREFIX = "diq-viewpoint:";
const key = (userId: string, dealershipId: string) => `${PREFIX}${userId}:${dealershipId}`;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export function subscribeViewpoint(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
/** Kept for this browser tab only, separately for each person and dealership. */
export function readViewpoint(userId: string, dealershipId: string): Viewpoint | null {
  try { const v = sessionStorage.getItem(key(userId, dealershipId)); return v && (ALL as readonly string[]).includes(v) ? (v as Viewpoint) : null; } catch { return null; }
}
export function writeViewpoint(userId: string, dealershipId: string, v: Viewpoint) { try { sessionStorage.setItem(key(userId, dealershipId), v); } catch { /* the choice lasts for this page only */ } emit(); }
export function clearViewpoint(userId: string, dealershipId: string) { try { sessionStorage.removeItem(key(userId, dealershipId)); } catch { /* nothing kept */ } emit(); }
/** Sign-out or a different account: every saved viewpoint in this tab is forgotten. */
export function clearAllViewpoints() {
  try { for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k?.startsWith(PREFIX)) sessionStorage.removeItem(k); } } catch { /* nothing kept */ }
  emit();
}

const D_SHARED = /^\/(leads|conversations|trade-ins|inspect|internal-chat)(?:\/|$)/;
const D_TO_C = /^\/(calendar|profile|league)\/?$/;
const D_INVENTORY = /^\/inventory(?:\/[0-9a-f-]{36})?\/?$/;
const C_TO_D = /^\/(leads|conversations|internal-chat|calendar|trade-ins|inspect|profile|ai-team|marketing|inventory|league)(?:\/|$)/;

/** Salesperson viewpoint on a management address: the salesperson page for the same tool, when there is one. */
export function salespersonPath(pathname: string, dealershipId: string): string | null {
  const base = `/d/${dealershipId}`;
  if (pathname !== base && !pathname.startsWith(`${base}/`)) return null;
  const suffix = pathname.slice(base.length);
  return D_TO_C.test(suffix) || D_INVENTORY.test(suffix) ? `/c/${dealershipId}${suffix}` : null;
}
/** Management viewpoint on a salesperson address: the management page for the same tool, when there is one. */
export function managementPath(pathname: string, dealershipId: string): string | null {
  const base = `/c/${dealershipId}`;
  // The salesperson dashboard's management counterpart is the store dashboard; the layout moves there once.
  if (pathname === base || pathname === `${base}/`) return `/d/${dealershipId}`;
  if (!pathname.startsWith(`${base}/`)) return null;
  const suffix = pathname.slice(base.length);
  return C_TO_D.test(suffix) ? `/d/${dealershipId}${suffix}` : null;
}
/** Pages a salesperson viewpoint keeps open under the management address (the dashboard and shared customer tools). */
export function salespersonCanStay(pathname: string, dealershipId: string) {
  const base = `/d/${dealershipId}`;
  const suffix = pathname.slice(base.length);
  return pathname === base || suffix === "/" || (pathname.startsWith(`${base}/`) && D_SHARED.test(suffix));
}
/** Where an explicit switch goes when the current page does not exist in the chosen viewpoint; null keeps the page. */
export function viewpointDestination(v: Viewpoint, pathname: string, dealershipId: string): string | null {
  if (v !== "salesperson" || !pathname.startsWith(`/d/${dealershipId}`)) return null;
  if (salespersonCanStay(pathname, dealershipId) || salespersonPath(pathname, dealershipId)) return null;
  return `/c/${dealershipId}`;
}
