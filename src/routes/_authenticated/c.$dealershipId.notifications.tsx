import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { CustomerActivity } from "@/components/home/CustomerActivity";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/notifications")({
  head: () => pageMeta("Customer Activity — DealerIQ", "Handoffs, customer chats, leads and updates in one prioritized, deduplicated list."),
  component: Notifications,
});

function Notifications() {
  const { dealershipId } = Route.useParams();
  const { user } = useWorkspace(dealershipId);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  const q = useQuery({ queryKey: ["activity-queue", dealershipId], refetchInterval: 30000, queryFn: async () => {
    const { data, error } = await supabase.rpc("handoff_queue", { _dealership_id: dealershipId }); if (error) throw error; return data; } });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Salesperson" title="Customer Activity" />
      <CustomerActivity dealershipId={dealershipId} me={user.id} queue={q.data ?? []} now={now} full />
    </div>
  );
}
