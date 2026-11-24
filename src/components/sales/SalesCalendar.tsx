import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { fmtInTz } from "@/lib/sales/sales";
import { staffName, type SalesCtx } from "./SalesShell";
import { selectCls } from "./ProspectList";
import { AppointmentDialog, setApptStatus, type Appt } from "./AppointmentDialog";

export function SalesCalendar({ ctx }: { ctx: SalesCtx }) {
  const qc = useQueryClient(); const [rep, setRep] = useState(ctx.role === "manager" ? "" : ctx.userId); const [showCancelled, setShowCancelled] = useState(false); const [edit, setEdit] = useState<Appt | null>(null);
  const from = useMemo(() => { const d = new Date(); d.setDate(d.getDate() - 7); d.setHours(0, 0, 0, 0); return d.toISOString(); }, []);
  const appts = useQuery({ queryKey: ["diq-sales-calendar", from], queryFn: async () => {
    const r = await supabase.from("diq_sales_appointments").select("*, diq_sales_prospects(store_name)").gte("starts_at", from).order("starts_at").limit(500);
    if (r.error) throw r.error; return r.data; } });
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("diq-sales") });
  const rows = (appts.data ?? []).filter((a) => (!rep || a.rep_id === rep) && (showCancelled || a.status !== "cancelled"));
  const days = new Map<string, typeof rows>();
  for (const a of rows) { const k = new Date(a.starts_at).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }); days.set(k, [...(days.get(k) ?? []), a]); }
  return <>
    <PageHeader eyebrow="Internal" title="Sales calendar" description="Demos, callbacks and meetings from the last 7 days onward. Schedule new ones from a prospect." />
    <div className="mb-4 flex flex-wrap items-center gap-3">
      {ctx.role === "manager" && <select className={selectCls} value={rep} onChange={(e) => setRep(e.target.value)} aria-label="Rep filter"><option value="">All reps</option>{ctx.staff.map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} />Show cancelled</label>
    </div>
    {appts.isError && <p className="text-destructive">Could not load calendar: {(appts.error as Error).message}</p>}
    {days.size === 0 && !appts.isPending && <p className="text-muted-foreground">No appointments.</p>}
    <div className="space-y-5">{[...days].map(([day, list]) => <section key={day}><h2 className="mb-2 text-sm font-semibold uppercase text-muted-foreground">{day}</h2>
      <ul className="divide-y rounded-lg border bg-card">{list.map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
        <div><b className="capitalize">{a.kind}</b> · <Link to="/sales/prospects/$prospectId" params={{ prospectId: a.prospect_id }} className="text-primary hover:underline">{a.diq_sales_prospects?.store_name ?? "Prospect"}</Link>
          <div className="text-xs text-muted-foreground">{fmtInTz(a.starts_at, a.timezone)} · {a.duration_minutes} min · {staffName(ctx.staff, a.rep_id)} · <span className={a.status === "cancelled" ? "text-destructive" : ""}>{a.status}</span></div></div>
        {a.status === "scheduled" && <div className="flex gap-1"><Button size="sm" variant="outline" onClick={() => setEdit(a as Appt)}>Edit / reschedule</Button><Button size="sm" variant="ghost" onClick={async () => { if (window.confirm("Cancel this appointment?") && await setApptStatus(a.id, "cancelled")) refresh(); }}>Cancel</Button></div>}
      </li>)}</ul></section>)}</div>
    {edit && <AppointmentDialog ctx={ctx} prospectId={edit.prospect_id} appt={edit} open onOpenChange={(o) => { if (!o) setEdit(null); }} onSaved={refresh} />}
  </>;
}
