import { createFileRoute, Link, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { isDealerManager, isDealerOwner, isDealerStaff } from "@/lib/team/roles";
import { AssistantDock } from "@/components/assistant/AssistantDock";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { DEALERSHIP_MODULES } from "@/lib/modules";
import { canDeskDeals, canOpenDealerPath, inventoryOnly, isConsultantDealerPath, salespersonInventoryRedirect, salespersonNav } from "@/lib/workspace-access";

export const Route = createFileRoute("/_authenticated/d/$dealershipId")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Dealership workspace — DealerIQ Platform" },
      { name: "description", content: "Manage inventory, QR printing, leads, appointments, deals, and your sales team." },
      { property: "og:title", content: "Dealership workspace — DealerIQ Platform" },
      { property: "og:description", content: "DealerIQ dealership operations." },
    ],
  }),
  component: DealershipLayout,
});

function DealershipLayout() {
  const { dealershipId } = Route.useParams();
  const { roles, dealership, loading, platformAdmin, platformReason } = useWorkspace(dealershipId);
  const { pathname } = useLocation();
  if (loading) return <div className="p-10 text-muted-foreground" role="status">Loading…</div>;
  const base = `/d/${dealershipId}`;
  const staffOrAdmin = isDealerStaff(roles) || platformAdmin;
  const legacyInventory = !staffOrAdmin && roles.includes("consultant") ? salespersonInventoryRedirect(pathname, base, dealershipId) : null;
  if (legacyInventory) return legacyInventory.vehicleId
    ? <Navigate to="/c/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: legacyInventory.vehicleId }} replace />
    : <Navigate to="/c/$dealershipId/inventory" params={{ dealershipId }} replace />;
  if (!canOpenDealerPath(roles, pathname, base, platformAdmin)) {
    if (platformReason === "mfa") return <Denied message={<>Two-step verification is required to open a dealership workspace as a platform administrator. <Link to="/super-admin" className="underline">Complete two-step verification</Link> and then return here.</>} />;
    return <Denied message={`Management access is not authorized for ${dealership?.name ?? "this dealership"} with your current roles (${roles.join(", ") || "no active membership"}). A role at another dealership does not grant access here. No roles have been changed.`} />;
  }
  const staff = isDealerStaff(roles) || platformAdmin;
  // Shared customer/inspection pages retain database-enforced tenant and write permissions.
  const consultantPage = isConsultantDealerPath(pathname, base);
  if (dealership && !staff && roles.includes("consultant") && consultantPage) {
    return (
      <WorkspaceShell title={dealership.name} subtitle="Salesperson workspace" nav={salespersonNav(dealershipId)} salesperson={{ dealershipId, canManage: false }}>
        <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>
      </WorkspaceShell>
    );
  }
  if (!dealership || !staff) return <Denied message="You don't have dealership staff access to this workspace." />;

  const nav = [
    { to: base, label: "Dashboard" },
    { to: `${base}/ai-team`, label: "AI Team" },
    { to: `${base}/leads`, label: "Leads" },
    ...(isDealerManager(roles) || platformAdmin ? [{ to: `${base}/lot-traffic`, label: "Digital Lot Traffic" }] : []),
    { to: `${base}/conversations`, label: "Conversations" },
    { to: `${base}/internal-chat`, label: "Internal Chat" },
    { to: `${base}/calendar`, label: "Calendar" },
    { to: `${base}/deals`, label: "Deal Desk" },
    ...(isDealerManager(roles) ? [{ to: `${base}/offers`, label: "Rates & incentives" }] : []),
    { to: `${base}/trade-ins`, label: "Trade-Ins" },
    { to: `${base}/inspect`, label: "Inspect Vehicle" },
    { to: `${base}/inspect?mode=auction`, label: "Auction Evaluation" },
    { to: `${base}/inventory`, label: "Inventory" },
    { to: `${base}/inventory-manager`, label: "Inventory Manager" },
    { to: `${base}/print`, label: "Inventory & Print" },
    { to: `${base}/signage`, label: "Dealership QR & Signs" },
    { to: `${base}/stips`, label: "Stipulations" },
    { to: `${base}/lenders`, label: "Lenders" },
    { to: `${base}/dave`, label: "D.A.I.V.E. Agent Studio" },
    { to: `${base}/test-dave`, label: "Test D.A.I.V.E." },
    { to: `${base}/follow-up`, label: "D.A.I.V.E. Follow-Up" },
    { to: `${base}/marketing`, label: "Marketing" },
    { to: `${base}/harborshield`, label: "HarborShield 360" },
    { to: `${base}/alerts`, label: "Alert Routing" },
    { to: `${base}/team`, label: "Sales Team" },
    { to: `${base}/profile`, label: "My Card & Profile" },
    { to: `${base}/m/reports`, label: "Reports", badge: "P12" },
    { to: `${base}/integrations`, label: "Integrations" },
    { to: `${base}/settings`, label: "Settings" },
    ...(isDealerManager(roles)?[{to:`${base}/admin`,label:isDealerOwner(roles)?"Owner administration":"Admin"},{to:`${base}/website-chat`,label:"Website Chat Analytics"}]:[]),
  ];
  const platformView = platformAdmin && roles.length === 0;
  return (
    <WorkspaceShell title={dealership.name} subtitle={platformView ? "Platform administrator view" : inventoryOnly(roles) ? "Inventory manager workspace" : "Management workspace"} nav={inventoryOnly(roles) ? nav.filter(n => /\/(inventory|inventory-manager|print|signage)(\/|$)/.test(n.to)) : nav}>
      {platformView && <div role="status" className="mb-6 border-l-4 border-primary bg-primary/10 p-4 text-sm text-foreground"><strong>Platform administrator view.</strong> You are not a member of this dealership; two-step verification was required to open it. Every action stays database-enforced.</div>}
      {pathname === `${base}/demo` ? <Outlet /> : <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>}
    </WorkspaceShell>
  );
}
