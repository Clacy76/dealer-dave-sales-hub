import { isDealerManager, isDealerStaff } from "@/lib/team/roles";

/** Uses verified membership roles only; does not create new database roles. */
export const canDeskDeals = (roles: readonly string[]) => isDealerManager(roles);
export const canPrintInventory = (roles: readonly string[]) => isDealerStaff(roles);
export const inventoryOnly = (roles: readonly string[]) => roles.includes("inventory_staff") && !canDeskDeals(roles) && !roles.includes("consultant");

/** The deliberate salesperson sidebar, shared by /c and legacy shared /d destinations. */
export const salespersonNav = (dealershipId: string) => {
  const base = `/c/${dealershipId}`;
  return [
    { to: `${base}/leads`, label: "Leads" },
    { to: `${base}/conversations`, label: "Conversations" },
    { to: `${base}/internal-chat`, label: "Internal Chat" },
    { to: `${base}/calendar`, label: "Calendar" },
    { to: `${base}/trade-ins`, label: "Trade-Ins" },
    { to: `${base}/inventory`, label: "Inventory" },
  ];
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