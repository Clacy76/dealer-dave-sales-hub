import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { alertsQuery } from "@/lib/alerts/alerts";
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
  const qc = useQueryClient();
  const alerts = useQuery(alertsQuery(dealershipId));
  const unread = alerts.data?.unread ?? 0;
  const [clearing, setClearing] = useState(false);
  // Marks every one of this person's alerts at this store as read, which empties the bell count. Open handoffs stay listed until handled.
  const clearAll = async () => {
    setClearing(true);
    const { data, error } = await supabase.rpc("alerts_mark_read", { _d: dealershipId, _ids: null as unknown as string[] });
    setClearing(false);
    if (error) { toast.error("Couldn't clear your alerts. Nothing was changed."); return; }
    toast.success(`${data ?? 0} alert${data === 1 ? "" : "s"} cleared`);
    await Promise.all([qc.invalidateQueries({ queryKey: ["alerts", dealershipId] }), qc.invalidateQueries({ queryKey: ["calm-home"] })]);
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Salesperson" title="Customer Activity" action={unread > 0 ? <Button variant="outline" className="min-h-11" disabled={clearing} onClick={() => { void clearAll(); }}><CheckCheck />{clearing ? "Clearing…" : `Clear all alerts (${unread})`}</Button> : undefined} />
      <CustomerActivity dealershipId={dealershipId} me={user.id} queue={q.data ?? []} now={now} full />
    </div>
  );
}
