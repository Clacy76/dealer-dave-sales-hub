import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { AlertInbox } from "@/components/alerts/AlertInbox";
import { PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/notifications")({
  head: () => pageMeta("Notifications — DealerIQ", "Your alerts: handoffs, customer messages, leads, appointments and deal updates."),
  component: Notifications,
});

function Notifications() {
  const { dealershipId } = Route.useParams();
  const { user } = useWorkspace(dealershipId);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Salesperson" title="Notifications" />
      <PanelPrefsProvider userId={user.id}><AlertInbox dealershipId={dealershipId} userId={user.id} /></PanelPrefsProvider>
    </div>
  );
}
