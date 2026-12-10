import { createFileRoute } from "@tanstack/react-router";
import { isDealerOwner } from "@/lib/team/roles";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { Hs36Program } from "@/components/hs36/Hs36Program";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/harborshield")({
  head: () => pageMeta("HarborShield ThreeSixty gifts — DealerIQ", "Configure the HarborShield ThreeSixty gift program and see retention counts."),
  component: Page,
});
function Page() {
  const { dealershipId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  if (!isManager(roles)) return <Denied message="Only owners and store admins can view the HarborShield program." />;
  return (
    <>
      <PageHeader eyebrow="Customer retention" title="HarborShield ThreeSixty" description="Gift customers a HarborShield ThreeSixty invitation at delivery. They decide whether to join and what to share. Membership is never marketing permission." />
      <Hs36Program dealershipId={dealershipId} me={user.id} owner={isDealerOwner(roles)} />
    </>
  );
}
