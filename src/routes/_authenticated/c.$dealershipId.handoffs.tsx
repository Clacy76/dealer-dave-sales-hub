import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { teamQuery } from "@/lib/queries";
import { HandoffQueue } from "@/components/crm/HandoffQueue";
import { PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/handoffs")({
  head: () => pageMeta("D.A.I.V.E. handoffs — DealerIQ", "Customers who asked D.A.I.V.E. for a salesperson: claim, read the history and acknowledge."),
  component: Handoffs,
});

function Handoffs() {
  const { dealershipId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  const me = user.id; const qc = useQueryClient();
  const [now, setNow] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const team = useQuery(teamQuery(dealershipId));
  const people = (team.data ?? []).filter((m) => m.active);
  const nameOf = (id: string | null) => { const p = people.find((m) => m.user_id === id)?.profile; return id === me ? "You" : id ? (p?.full_name || p?.email || "Teammate") : "Unassigned"; };
  const q = useQuery({ queryKey: ["handoff-page", dealershipId], refetchInterval: 30000, queryFn: async () => { const { data, error } = await supabase.rpc("handoff_queue", { _dealership_id: dealershipId }); if (error) throw error; return data ?? []; } });
  const queue = q.data ?? [];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Salesperson" title="D.A.I.V.E. handoffs" description="Claim a waiting customer, read the conversation, then acknowledge." />
      <PanelPrefsProvider userId={me}>
        <HandoffQueue dealershipId={dealershipId} queue={queue} now={now} me={me} manager={isManager(roles)} people={people} nameOf={nameOf}
          onChange={() => qc.invalidateQueries({ queryKey: ["handoff-page", dealershipId] })} toAck={queue.filter((h) => h.status === "claimed" && h.claimed_by === me && !h.ack_at)} />
      </PanelPrefsProvider>
    </div>
  );
}
