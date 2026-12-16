import { createFileRoute, Link, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { isDealerStaff } from "@/lib/team/roles";
import { AssistantDock } from "@/components/assistant/AssistantDock";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { ManagementPageNotice } from "@/components/workspace/ViewpointSwitcher";
import { useViewpoint } from "@/lib/use-viewpoint";
import { canOpenDealerPath, isConsultantDealerPath, salespersonInventoryRedirect, salespersonNav } from "@/lib/workspace-access";
import { managementNav, managementSubtitle } from "@/lib/workspace-nav";
import { salespersonCanStay, salespersonPath } from "@/lib/workspace-viewpoint";
import { ExploreMoreStrip } from "@/components/explore/ExploreMoreStrip";
import { leagueSearch } from "@/lib/league/rules";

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
  const { roles, dealership, loading, platformAdmin, platformReason, viewpoint, viewpoints, selectViewpoint } = useViewpoint(dealershipId);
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
  const view = viewpoint ? { current: viewpoint, allowed: viewpoints, onSelect: selectViewpoint } : undefined;
  // The salesperson shell follows the person's chosen viewpoint (or a salesperson-only role), never the address.
  // Shared customer/inspection pages retain database-enforced tenant and write permissions.
  if (dealership && viewpoint === "salesperson") {
    const inventory = salespersonInventoryRedirect(pathname, base, dealershipId);
    if (inventory) return inventory.vehicleId
      ? <Navigate to="/c/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: inventory.vehicleId }} replace />
      : <Navigate to="/c/$dealershipId/inventory" params={{ dealershipId }} replace />;
    const equivalent = salespersonPath(pathname, dealershipId);
    if (equivalent?.endsWith("/calendar")) return <Navigate to="/c/$dealershipId/calendar" params={{ dealershipId }} replace />;
    if (equivalent?.endsWith("/profile")) return <Navigate to="/c/$dealershipId/profile" params={{ dealershipId }} replace />;
    if (equivalent?.endsWith("/league")) return <Navigate to="/c/$dealershipId/league" params={{ dealershipId }} search={leagueSearch(Object.fromEntries(new URLSearchParams(window.location.search)))} replace />;
    const shared = staff ? salespersonCanStay(pathname, dealershipId) : isConsultantDealerPath(pathname, base);
    if (shared || staff) return (
      <WorkspaceShell title={dealership.name} subtitle="Salesperson workspace" nav={salespersonNav(dealershipId, canOpenDealerPath(roles, base, base, platformAdmin))} salesperson={{ dealershipId, canManage: false }} {...(view ? { view } : {})}>
        {shared ? <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>
          : <ManagementPageNotice dealershipId={dealershipId} allowed={viewpoints} onSelect={selectViewpoint} />}
        <ExploreMoreStrip />
      </WorkspaceShell>
    );
  }
  if (!dealership || !staff) return <Denied message="You don't have dealership staff access to this workspace." />;

  const platformView = platformAdmin && roles.length === 0;
  return (
    <WorkspaceShell title={dealership.name} subtitle={managementSubtitle(roles, platformAdmin)} nav={managementNav(dealershipId, roles, platformAdmin)} {...(view ? { view } : {})}>
      {platformView && <div role="status" className="mb-6 border-l-4 border-primary bg-primary/10 p-4 text-sm text-foreground"><strong>Platform administrator view.</strong> You are not a member of this dealership; two-step verification was required to open it. Every action stays database-enforced.</div>}
      {pathname === `${base}/demo` ? <Outlet /> : <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>}
    </WorkspaceShell>
  );
}
