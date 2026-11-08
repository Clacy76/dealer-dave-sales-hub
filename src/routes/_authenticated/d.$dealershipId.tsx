import { createFileRoute, Outlet } from "@tanstack/react-router";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { DEALERSHIP_MODULES } from "@/lib/modules";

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
  const { roles, dealership, loading } = useWorkspace(dealershipId);
  if (loading) return <div className="p-10 text-muted-foreground" role="status">Loading…</div>;
  const staff = roles.some((r) => r !== "consultant");
  if (!dealership || !staff) return <Denied message="You don't have dealership staff access to this workspace." />;

  const base = `/d/${dealershipId}`;
  const mod = (slug: string) => DEALERSHIP_MODULES.find((m) => m.slug === slug);
  const nav = [
    { to: base, label: "Dashboard" },
    { to: `${base}/inventory`, label: "Inventory" },
    { to: `${base}/print`, label: "Inventory & Print" },
    { to: `${base}/leads`, label: "Leads" },
    { to: `${base}/conversations`, label: "Conversations" },
    { to: `${base}/deals`, label: "Deal Desk" },
    { to: `${base}/lenders`, label: "Lenders" },
    ...["appointments", "follow-up"].map((s) => ({ to: `${base}/m/${s}`, label: mod(s)?.label ?? s, badge: "Deferred" })),
    { to: `${base}/team`, label: "Sales Team" },
    { to: `${base}/m/reports`, label: "Reports", badge: "P12" },
    { to: `${base}/integrations`, label: "Integrations" },
    { to: `${base}/settings`, label: "Settings" },
  ];
  return (
    <WorkspaceShell title={dealership.name} subtitle="Dealership workspace" nav={nav}>
      <Outlet />
    </WorkspaceShell>
  );
}
