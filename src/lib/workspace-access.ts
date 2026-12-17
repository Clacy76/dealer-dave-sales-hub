import { isDealerManager, isDealerStaff } from "@/lib/team/roles";

/** Uses verified membership roles only; does not create new database roles. */
export const canDeskDeals = (roles: readonly string[]) => isDealerManager(roles);
export const canPrintInventory = (roles: readonly string[]) => isDealerStaff(roles);
export const inventoryOnly = (roles: readonly string[]) => roles.includes("inventory_staff") && !canDeskDeals(roles) && !roles.includes("consultant");

/**
 * The deliberate salesperson sidebar, shared by /c and legacy shared /d destinations. `dashboard` points the way back to
 * the management dashboard for people who may open it (a manager, owner or administrator working in the salesperson view);
 * everyone else gets their own salesperson home, so the button is always there.
 */
export const salespersonNav = (dealershipId: string, dashboard = false) => {
  const base = `/c/${dealershipId}`;
  return [
    { to: dashboard ? `/d/${dealershipId}` : base, label: "Dashboard" },
    { to: `${base}/leads`, label: "Leads" },
    { to: `${base}/conversations`, label: "Conversations" },
    { to: `${base}/internal-chat`, label: "Internal Chat" },
    { to: `${base}/calendar`, label: "Calendar" },
    { to: `${base}/trade-ins`, label: "Trade-Ins" },
    { to: `${base}/inspect`, label: "Inspect Vehicle" },
    { to: `${base}/inventory`, label: "Inventory" },
    { to: `${base}/profile`, label: "My Profile & Card" },
  ];
};

/** Legacy /d inventory paths a salesperson-only member opens are redirected to the view-only /c equivalent. */
export const salespersonInventoryRedirect = (path: string, base: string, dealershipId: string) => {
  const m = /^\/inventory(?:\/([0-9a-f-]{36}))?\/?$/.exec(path.slice(base.length));
  if (!path.startsWith(`${base}/`) || !m) return null;
  return { dealershipId, vehicleId: m[1] ?? null };
};

/** Shared dealer pages that retain the consultant shell; database permissions remain authoritative. */
export const isConsultantDealerPath = (path: string, base: string) => path.startsWith(`${base}/`) && /^\/(leads|conversations|trade-ins|inspect|internal-chat)(?:\/|$)/.test(path.slice(base.length));
export function canOpenDealerPath(roles: readonly string[], path: string, base: string, platformAdmin = false) {
  if (path !== base && !path.startsWith(`${base}/`)) return false;
  // A server-verified platform administrator with a two-step session may open every
  // dealership page; this is not a membership role, and in-page rules plus database
  // policies still decide each individual action.
  if (platformAdmin) return true;
  if (!roles.length) return false;
  const suffix = path.slice(base.length);
  if (/^\/internal-chat(?:\/|$)/.test(suffix)) return true;
  if (/^\/deals(?:\/|$)/.test(suffix)) return canDeskDeals(roles);
  if (/^\/(print|inventory-manager|signage)(?:\/|$)/.test(suffix)) return canPrintInventory(roles);
  if (/^\/inspect(?:\/|$)/.test(suffix)) return true;
  if (canDeskDeals(roles)) return true;
  if (roles.includes("consultant") && isConsultantDealerPath(path, base)) return true;
  return roles.includes("inventory_staff") && /^\/(inventory|inventory-manager|print|signage)(?:\/|$)/.test(suffix);
}