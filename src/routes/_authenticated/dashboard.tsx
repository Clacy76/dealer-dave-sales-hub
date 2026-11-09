import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useDashboardPath } from "@/lib/use-dashboard-path";
import { pageMeta } from "@/lib/route-meta";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageMeta("Dashboard — DealerIQ", "Open your authorized DealerIQ dashboard."),
  component: DashboardEntry,
});
function DashboardEntry() {
  const dashboard = useDashboardPath();
  const navigate = useNavigate();
  useEffect(() => { if (dashboard.ready) navigate({ to: dashboard.path, replace: true }); }, [dashboard.ready, dashboard.path, navigate]);
  return <p role="status" className="p-8 text-muted-foreground">{dashboard.error ? "Couldn't open your dashboard. Refresh to try again." : "Opening your dashboard…"}</p>;
}
