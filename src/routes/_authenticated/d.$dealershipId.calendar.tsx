import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { AppointmentCalendar } from "@/components/calendar/AppointmentCalendar";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/calendar")({
  head: () => pageMeta("Appointment Calendar — DealerIQ", "See every customer appointment by day and time, and book new ones."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return (
    <>
      <PageHeader eyebrow="Showroom" title="Appointment Calendar" description="Every customer appointment this week. New bookings alert managers and the assigned salesperson." />
      <AppointmentCalendar dealershipId={dealershipId} manager />
    </>
  );
}
