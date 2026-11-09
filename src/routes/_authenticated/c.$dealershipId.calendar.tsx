import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { AppointmentCalendar } from "@/components/calendar/AppointmentCalendar";
import { useWorkspace } from "@/lib/use-workspace";
import { canDeskDeals } from "@/lib/workspace-access";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/calendar")({
  head: () => pageMeta("My Appointments — DealerIQ", "Your customer appointments by day and time."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  return (
    <>
      <PageHeader eyebrow="Salesperson" title="My Appointments" description="Your customers' appointments. You're alerted when one is booked for you." />
      <AppointmentCalendar dealershipId={dealershipId} manager={canDeskDeals(roles)} />
    </>
  );
}
