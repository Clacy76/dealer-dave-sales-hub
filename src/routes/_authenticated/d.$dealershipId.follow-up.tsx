import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { FollowUpCommandCenter } from "@/components/followup/FollowUpCommandCenter";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/follow-up")({
  head: () => pageMeta("D.A.I.V.E. Follow-Up Command Center — DealerIQ", "Configure D.A.I.V.E.'s customer follow-up cadences, contact rules, templates and queue."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return (
    <>
      <PageHeader eyebrow="D.A.I.V.E." title="Follow-Up Command Center" description="Managers set the timetable. D.A.I.V.E. only contacts consented customers, inside business hours, with approved messages." />
      <FollowUpCommandCenter dealershipId={dealershipId} />
    </>
  );
}
