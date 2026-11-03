import { pageMeta } from "@/lib/route-meta";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { ROLE_LABELS } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My Day — DealerIQ Consultant", "Your dealership consultant workspace; sales workflow rebuild is deferred."),
  component: MyDay,
});

function MyDay() {
  const { dealershipId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  return (
    <>
      <PageHeader title="My Day" description={`${user.email} · ${roles.map((r) => ROLE_LABELS[r]).join(", ")}`} />
      <div className="grid gap-4 md:grid-cols-3">
        {["Leads to work", "Appointments today", "Unread conversations"].map((t) => (
          <div key={t} className="rounded-lg border bg-card p-5 shadow-card">
            <p className="text-sm text-muted-foreground">{t}</p>
            <p className="mt-2 font-display text-3xl font-bold">0</p>
            <p className="mt-1 text-xs text-muted-foreground">No records yet</p>
          </div>
        ))}
      </div>
    </>
  );
}
