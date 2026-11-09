import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader, Denied } from "@/components/WorkspaceShell";
import { DaveStudio } from "@/components/dave/DaveStudio";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/dave")({
  head: () => pageMeta("Dave Agent Studio — DealerIQ", "Configure Dave's persona, road-to-the-sale steps, versions and test chat."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  if (!isManager(roles)) return <Denied message="Only owners and sales managers can configure Dave." />;
  return (
    <>
      <PageHeader eyebrow="Dave" title="Agent Studio" description="Set how Dave talks, which sales steps he follows, and test every change before publishing." />
      <DaveStudio dealershipId={dealershipId} />
    </>
  );
}
