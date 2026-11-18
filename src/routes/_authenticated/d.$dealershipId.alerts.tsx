import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager, ROLE_LABELS } from "@/lib/modules";
import { teamQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/alerts")({
  head: () => pageMeta("Alert routing — DealerIQ", "Choose who receives QR scan, lead, handoff and escalation alerts."),
  component: AlertRouting,
});

const MODES = { pool: "Everyone in the on-duty pool", round_robin: "One pool member at a time (round-robin)", managers: "Managers only" } as const;

function AlertRouting() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const team = useQuery(teamQuery(dealershipId));
  const s = useQuery({ queryKey: ["alert-settings", dealershipId], queryFn: async () => {
    const { data, error } = await supabase.from("alert_settings").select("*").eq("dealership_id", dealershipId).maybeSingle();
    if (error) throw error; return data;
  } });
  const [mode, setMode] = useState<keyof typeof MODES>("pool"); const [pool, setPool] = useState<string[]>([]);
  const [esc, setEsc] = useState(15); const [thr, setThr] = useState(30);
  useEffect(() => { if (s.data) { setMode(s.data.routing as keyof typeof MODES); setPool(s.data.pool_user_ids); setEsc(s.data.escalate_minutes); setThr(s.data.qr_throttle_minutes); } }, [s.data]);
  if (!isManager(roles)) return <p className="text-muted-foreground">Only owners and store admins can change alert routing.</p>;
  const save = async () => {
    const { error } = await supabase.from("alert_settings").upsert({ dealership_id: dealershipId, routing: mode, pool_user_ids: pool, escalate_minutes: esc, qr_throttle_minutes: thr, updated_at: new Date().toISOString() });
    if (error) toast.error(error.message); else { toast.success("Alert routing saved"); qc.invalidateQueries({ queryKey: ["alert-settings", dealershipId] }); }
  };
  const people = (team.data ?? []).filter((m) => m.active);
  return (
    <>
      <PageHeader eyebrow="Live Alert Center" title="Alert routing" description="Leads and chats with an assigned salesperson always go to that person. These rules decide who hears about unassigned activity." />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="font-display text-lg font-bold">Unassigned activity goes to</h2>
          {(Object.keys(MODES) as (keyof typeof MODES)[]).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="radio" name="mode" checked={mode === k} onChange={() => setMode(k)} />{MODES[k]}</label>
          ))}
          <h3 className="pt-2 text-sm font-bold">On-duty pool (BDC / floor)</h3>
          <ul className="space-y-1">{people.map((m) => (
            <li key={m.user_id}><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pool.includes(m.user_id)} onChange={(e) => setPool(e.target.checked ? [...pool, m.user_id] : pool.filter((x) => x !== m.user_id))} />{m.profile?.full_name || m.profile?.email || "Teammate"} <span className="text-xs text-muted-foreground">{ROLE_LABELS[m.role]}</span></label></li>
          ))}</ul>
          <p className="text-xs text-muted-foreground">If the pool is empty, managers receive the alert. Alerts are never sent to every salesperson.</p>
        </section>
        <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="font-display text-lg font-bold">Timing</h2>
          <div><Label htmlFor="esc">Escalate unclaimed handoffs to managers after (minutes past reply target)</Label><Input id="esc" type="number" min={5} max={240} value={esc} onChange={(e) => setEsc(Number(e.target.value))} /></div>
          <div><Label htmlFor="thr">Only one QR-scan alert per vehicle every (minutes)</Label><Input id="thr" type="number" min={5} max={1440} value={thr} onChange={(e) => setThr(Number(e.target.value))} /></div>
          <p className="text-xs text-muted-foreground">QR scans are anonymous activity. They don't prove a customer is on the lot.</p>
          <p className="text-xs text-muted-foreground">Overdue follow-ups and escalations are checked whenever a team member has DealerIQ open; an always-on background check isn't set up yet.</p>
          <Button onClick={save}>Save routing</Button>
        </section>
      </div>
    </>
  );
}
