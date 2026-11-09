import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { FollowUpCommandCenter } from "@/components/followup/FollowUpCommandCenter";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/follow-up")({
  head: () => pageMeta("Dave Follow-Up Command Center — DealerIQ", "Configure Dave's customer follow-up cadences, contact rules, templates and queue."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return (
    <>
      <PageHeader eyebrow="Dave" title="Follow-Up Command Center" description="Managers set the timetable. Dave only contacts consented customers, inside business hours, with approved messages." />
      <FollowUpCommandCenter dealershipId={dealershipId} />
    </>
  );
}
