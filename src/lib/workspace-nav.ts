import { MARKETPLACE_NETWORK_READY } from "@/lib/release-gates";
import { isDealerManager, isDealerOwner } from "@/lib/team/roles";
import { inventoryOnly } from "@/lib/workspace-access";

/** The management sidebar for one dealership. Only dealership tools: DealerIQ's internal Sales CRM is never listed here. */
export function managementNav(dealershipId: string, roles: readonly string[], platformAdmin: boolean) {
  const base = `/d/${dealershipId}`;
  const nav: { to: string; label: string; badge?: string }[] = [
    { to: base, label: "Dashboard" },
    { to: `${base}/ai-team`, label: "AI Team" },
    { to: `${base}/leads`, label: "Leads" },
    ...(isDealerManager(roles) || platformAdmin ? [{ to: `${base}/lot-traffic`, label: "Digital Lot Traffic" }] : []),
    { to: `${base}/conversations`, label: "Conversations" },
    { to: `${base}/internal-chat`, label: "Internal Chat" },
    { to: `${base}/calendar`, label: "Calendar" },
    { to: `${base}/deals`, label: "Deal Desk" },
    ...(isDealerManager(roles) ? [{ to: `${base}/offers`, label: "Rates & incentives" }] : []),
    ...(MARKETPLACE_NETWORK_READY && isDealerManager(roles) ? [{ to: `${base}/marketplace`, label: "Marketplace" }] : []),
    { to: `${base}/trade-ins`, label: "Trade-Ins" },
    { to: `${base}/inspect`, label: "Inspect Vehicle" },
    { to: `${base}/inspect?mode=auction`, label: "Auction Evaluation" },
    { to: `${base}/inventory`, label: "Inventory" },
    { to: `${base}/inventory-manager`, label: "Inventory Manager" },
    { to: `${base}/print`, label: "Inventory & Print" },
    { to: `${base}/signage`, label: "Dealership QR & Signs" },
    { to: `${base}/stips`, label: "Stipulations" },
    { to: `${base}/lenders`, label: "Lenders" },
    { to: `${base}/dave`, label: "D.A.V.E. Agent Studio" },
    { to: `${base}/test-dave`, label: "Test D.A.V.E." },
    { to: `${base}/follow-up`, label: "D.A.V.E. Follow-Up" },
    { to: `${base}/marketing`, label: "Marketing" },
    { to: `${base}/harborshield`, label: "HarborShield 360" },
    { to: `${base}/alerts`, label: "Alert Routing" },
    { to: `${base}/team`, label: "Sales Team" },
    { to: `${base}/profile`, label: "My Card & Profile" },
    { to: `${base}/m/reports`, label: "Reports", badge: "P12" },
    { to: `${base}/integrations`, label: "Integrations" },
    { to: `${base}/settings`, label: "Settings" },
    ...(isDealerManager(roles) ? [{ to: `${base}/admin`, label: isDealerOwner(roles) ? "Owner administration" : "Admin" }, { to: `${base}/website-chat`, label: "Website Chat Analytics" }] : []),
  ];
  return inventoryOnly(roles) ? nav.filter((n) => /\/(inventory|inventory-manager|print|signage)(\/|$)/.test(n.to)) : nav;
}
export const managementSubtitle = (roles: readonly string[], platformAdmin: boolean) =>
  platformAdmin && roles.length === 0 ? "Platform administrator view" : inventoryOnly(roles) ? "Inventory manager workspace" : "Management workspace";
