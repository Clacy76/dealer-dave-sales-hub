import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { AssistantDock } from "@/components/assistant/AssistantDock";
import { isDealerManager } from "@/lib/team/roles";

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
  const { roles, dealership, loading, platformAdmin, platformReason } = useWorkspace(dealershipId);
  if (loading) return <div className="p-10 text-muted-foreground" role="status">Loading…</div>;
  if (!dealership || (roles.length === 0 && !platformAdmin)) {
    if (platformReason === "mfa") return <Denied message={<>Two-step verification is required to open a dealership workspace as a platform administrator. <Link to="/super-admin" className="underline">Complete two-step verification</Link> and then return here.</>} />;
    return <Denied message="You're not a member of this dealership." />;
  }
  const base = `/c/${dealershipId}`;
  const nav = [
    { to: `${base}/leads`, label: "Leads" },
    { to: `${base}/conversations`, label: "Conversations" },
    { to: `${base}/internal-chat`, label: "Internal Chat" },
    { to: `${base}/calendar`, label: "Calendar" },
    { to: `${base}/trade-ins`, label: "Trade-Ins" },
    { to: `${base}/inventory`, label: "Inventory" },
  ];
  return (
    <WorkspaceShell title={dealership.name} subtitle="Salesperson workspace" nav={nav} salesperson={{ dealershipId, canManage: isDealerManager(roles) || platformAdmin }}>
      {!isDealerManager(roles) && !platformAdmin && <p role="status" className="mb-4 text-sm text-muted-foreground">Salesperson view. Your account has no management access at this dealership; Team management is unavailable. Roles at other dealerships do not apply here.</p>}
      <AssistantDock dealershipId={dealershipId} roles={roles}><Outlet /></AssistantDock>
    </WorkspaceShell>
  );
}
