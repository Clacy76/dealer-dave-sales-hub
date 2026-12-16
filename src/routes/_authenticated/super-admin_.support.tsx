import { createFileRoute } from "@tanstack/react-router";
import { RequireTwoStep } from "@/components/security/RequireTwoStep";
import { WorkspaceShell, PageHeader } from "@/components/WorkspaceShell";
import { ADMIN_NAV } from "@/lib/admin/admin-access";
import { SupportQueue } from "@/components/support/SupportQueue";
import { useAuth } from "@/lib/auth";
import { pageMeta } from "@/lib/route-meta";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/_authenticated/super-admin_/support")({
  validateSearch: (search: Record<string, unknown>): { ticket?: string } => { const t = search["ticket"]; return typeof t === "string" && UUID.test(t) ? { ticket: t } : {}; },
  head: () => pageMeta("Support Tickets — DealerIQ Corporate", "Dealership support tickets across every store: unread, urgent, replies and status."),
  component: SupportTickets,
});

function SupportTickets() {
  const { ticket } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = useAuth();
  return (
    <RequireTwoStep>
      <WorkspaceShell title="DealerIQ Corporate" subtitle="Super administrator" nav={ADMIN_NAV}>
        <PageHeader title="Support Tickets" description="Issues reported by dealership staff across every store. Urgent tickets stay at the top until resolved." />
        {user && <SupportQueue userId={user.id} ticket={ticket} onSelect={(id) => { void navigate({ to: ".", search: id ? { ticket: id } : {} }); }} />}
      </WorkspaceShell>
    </RequireTwoStep>
  );
}
