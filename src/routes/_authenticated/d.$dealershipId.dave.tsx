import { createFileRoute } from "@tanstack/react-router";
import { isDealerOwner } from "@/lib/team/roles";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader, Denied } from "@/components/WorkspaceShell";
import { DaveStudio } from "@/components/dave/DaveStudio";
import { DaveUsageCard } from "@/components/dave/DaveUsageCard";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/dave")({
  head: () => pageMeta("D.A.I.V.E. Agent Studio — DealerIQ", "Configure D.A.I.V.E.'s persona, road-to-the-sale steps, versions and test chat."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  if (!isManager(roles)) return <Denied message="Only owners and store admins can configure D.A.I.V.E." />;
  return (
    <>
      <PageHeader eyebrow="D.A.I.V.E." title="Agent Studio" description="Set how D.A.I.V.E. talks, which sales steps he follows, and test every change before publishing." />
      <div className="mb-4"><DaveUsageCard dealershipId={dealershipId} isOwner={isDealerOwner(roles)} /></div>
      <DaveStudio dealershipId={dealershipId} />
    </>
  );
}
