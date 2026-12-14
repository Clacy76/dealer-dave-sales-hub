import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { CONSULTANT_MODULES } from "@/lib/modules";
import { AssistantDock } from "@/components/assistant/AssistantDock";
import { isDealerManager } from "@/lib/team/roles";
import { canDeskDeals } from "@/lib/workspace-access";

export const Route = createFileRoute("/_authenticated/c/$dealershipId")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "My Day — DealerIQ Platform" },
      { name: "description", content: "Your leads, conversations, appointments, deals, and digital card." },
      { property: "og:title", content: "My Day — DealerIQ Platform" },
      { property: "og:description", content: "DealerIQ consultant workspace." },
    ],
  }),
  component: ConsultantLayout,
});

function ConsultantLayout() {
  const { dealershipId } = Route.useParams();
  const { roles, dealership, loading, platformAdmin, platformReason } = useWorkspace(dealershipId);
  if (loading) return <div className="p-10 text-muted-foreground" role="status">Loading…</div>;
  if (!dealership || (roles.length === 0 && !platformAdmin)) {
    if (platformReason === "mfa") return <Denied message={<>Two-step verification is required to open a dealership workspace as a platform administrator. <Link to="/super-admin" className="underline">Complete two-step verification</Link> and then return here.</>} />;
    return <Denied message="You're not a member of this dealership." />;
  }
  const base = `/c/${dealershipId}`;
  const nav = [
    { to: base, label: "Dashboard" },
    { to: `${base}/ai-team`, label: "AI Team" },
    { to: `/d/${dealershipId}/leads`, label: "Leads" },
    { to: `/d/${dealershipId}/conversations`, label: "Conversations" },
    { to: `/d/${dealershipId}/internal-chat`, label: "Internal Chat" },
    { to: `${base}/calendar`, label: "Calendar" },
    { to: `/d/${dealershipId}/trade-ins`, label: "Trade-Ins" },
    ...(canDeskDeals(roles) ? [{ to: `/d/${dealershipId}/deals`, label: "Deal Desk" }] : []),
    { to: `${base}/inventory`, label: "Inventory" },
    { to: `${base}/marketing`, label: "Marketing" },
    { to: `${base}/profile`, label: "My Card & Profile" },
    ...(isDealerManager(roles) || platformAdmin ? [{ to: `/d/${dealershipId}/team`, label: "Sales Team" }] : []),
    ...CONSULTANT_MODULES.filter((m) => ["academy"].includes(m.slug)).map((m) => ({ to: `${base}/m/${m.slug}`, label: m.label, badge: m.status === "Planned" ? `P${m.phase}` : "Setup" })),
  ];
  return (
    <WorkspaceShell title={dealership.name} subtitle="Salesperson workspace" nav={nav}>
      {!isDealerManager(roles) && !platformAdmin && <p role="status" className="mb-4 text-sm text-muted-foreground">Salesperson view. Your account has no management access at this dealership; Team management is unavailable. Roles at other dealerships do not apply here.</p>}
      <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>
    </WorkspaceShell>
  );
}
