import { useEffect } from "react";
import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { useViewpoint } from "@/lib/use-viewpoint";
import { AssistantDock } from "@/components/assistant/AssistantDock";
import { isDealerManager } from "@/lib/team/roles";
import { canOpenDealerPath, salespersonNav } from "@/lib/workspace-access";
import { managementNav, managementSubtitle } from "@/lib/workspace-nav";
import { isManagementView, managementPath } from "@/lib/workspace-viewpoint";
import { ExploreMoreStrip } from "@/components/explore/ExploreMoreStrip";

export const Route = createFileRoute("/_authenticated/c/$dealershipId")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Salesperson workspace — DealerIQ Platform" },
      { name: "description", content: "Your leads, conversations, internal chat, appointments, trade-ins, and dealership inventory." },
      { property: "og:title", content: "Salesperson workspace — DealerIQ Platform" },
      { property: "og:description", content: "DealerIQ salesperson tools with dealership-authorized access." },
    ],
  }),
  component: ConsultantLayout,
});

function ConsultantLayout() {
  const { dealershipId } = Route.useParams();
  const { roles, dealership, loading, platformAdmin, platformReason, viewpoint, viewpoints, selectViewpoint } = useViewpoint(dealershipId);
  const { pathname, searchStr } = useLocation();
  const navigate = useNavigate();
  // A management viewpoint keeps its own navigation on this address too. Tools that have a management page open there;
  // the rest (handoffs, alerts) stay here inside the management workspace. The viewpoint itself never changes.
  const candidate = !loading && isManagementView(viewpoint) ? managementPath(pathname, dealershipId) : null;
  const target = candidate && canOpenDealerPath(roles, candidate, `/d/${dealershipId}`, platformAdmin) ? candidate : null;
  useEffect(() => { if (target) void navigate({ href: `${target}${searchStr ?? ""}`, replace: true }); }, [target, searchStr, navigate]);
  if (loading || target) return <div className="p-10 text-muted-foreground" role="status">Loading…</div>;
  if (!dealership || (roles.length === 0 && !platformAdmin)) {
    if (platformReason === "mfa") return <Denied message={<>Two-step verification is required to open a dealership workspace as a platform administrator. <Link to="/super-admin" className="underline">Complete two-step verification</Link> and then return here.</>} />;
    return <Denied message="You're not a member of this dealership." />;
  }
  const view = viewpoint ? { current: viewpoint, allowed: viewpoints, onSelect: selectViewpoint } : undefined;
  if (isManagementView(viewpoint)) return (
    <WorkspaceShell title={dealership.name} subtitle={managementSubtitle(roles, platformAdmin)} nav={managementNav(dealershipId, roles, platformAdmin)} {...(view ? { view } : {})}>
      <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>
    </WorkspaceShell>
  );
  return (
    <WorkspaceShell title={dealership.name} subtitle="Salesperson workspace" nav={salespersonNav(dealershipId, canOpenDealerPath(roles, `/d/${dealershipId}`, `/d/${dealershipId}`, platformAdmin))} salesperson={{ dealershipId, canManage: isDealerManager(roles) || platformAdmin }} {...(view ? { view } : {})}>
      {!isDealerManager(roles) && !platformAdmin && <p role="status" className="mb-4 text-sm text-muted-foreground">Salesperson view. Your account has no management access at this dealership; Team management is unavailable. Roles at other dealerships do not apply here.</p>}
      <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>
      <ExploreMoreStrip />
    </WorkspaceShell>
  );
}
