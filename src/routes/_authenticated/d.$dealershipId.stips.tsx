import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Settings2, ListChecks } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { StipBadge } from "@/components/stips/DealStips";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { customerName } from "@/lib/crm/queries";
import { KIND_LABEL, KIND_NOTE, STIP_KINDS, progress, type StipKind, type StipStatus } from "@/lib/stips/states";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/stips")({
  head: () => pageMeta("Stipulation Manager — DealerIQ", "Track missing, uploaded and accepted deal stipulations across your deals."),
  component: StipsPage,
});

function StipsPage() {
  const { dealershipId } = Route.useParams();
  const { roles, user } = useWorkspace(dealershipId);
  const manager = isManager(roles);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["stips-board", dealershipId], queryFn: async () => {
    const [s, settings, ver] = await Promise.all([
      supabase.from("deal_stips").select("id, deal_id, kind, status, updated_at, deal:deals(status, customer:customers(first_name, last_name))").eq("dealership_id", dealershipId).order("updated_at", { ascending: false }).limit(500),
      supabase.from("stip_settings").select("*").eq("dealership_id", dealershipId).maybeSingle(),
      supabase.from("stip_verifications").select("id, deal_id, target, status").eq("dealership_id", dealershipId).eq("status", "pending_approval"),
    ]);
    for (const r of [s, settings, ver]) if (r.error) throw r.error;
    return { stips: s.data!, settings: settings.data, pendingVer: ver.data! };
  } });
  const [form, setForm] = useState({ kinds: ["income", "residence", "insurance", "id"] as string[], hours: "24, 72, 168", ttl: 72, retention: 365 });
  useEffect(() => { const st = q.data?.settings; if (st) setForm({ kinds: st.enabled_kinds, hours: st.reminder_hours.join(", "), ttl: st.link_ttl_hours, retention: st.retention_days }); }, [q.data?.settings]);
  const save = async () => {
    const hours = form.hours.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0);
    const { error } = await supabase.rpc("stip_save_settings", { _d: dealershipId, _kinds: form.kinds, _hours: hours, _ttl: form.ttl, _retention: form.retention });
    if (error) toast.error(error.message); else { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["stips-board", dealershipId] }); }
  };
  const byDeal = new Map<string, NonNullable<typeof q.data>["stips"]>();
  for (const s of q.data?.stips ?? []) byDeal.set(s.deal_id, [...(byDeal.get(s.deal_id) ?? []), s]);
  const deals = [...byDeal.entries()].map(([id, rows]) => ({ id, rows, p: progress(rows.map((r) => r.status as StipStatus)) })).sort((a, b) => b.p.waiting - a.p.waiting || b.p.outstanding - a.p.outstanding);
  const totals = deals.reduce((t, d) => ({ waiting: t.waiting + d.p.waiting, outstanding: t.outstanding + d.p.outstanding, complete: t.complete + Number(d.p.complete) }), { waiting: 0, outstanding: 0, complete: 0 });

  return (
    <PanelPrefsProvider userId={user.id}>
      <PageHeader eyebrow="F&I" title="Stipulation Manager" description={`${totals.waiting} to review · ${totals.outstanding} outstanding · ${totals.complete} deals complete${manager ? ` · ${q.data?.pendingVer.length ?? 0} verification approvals` : ""}`} />
      <div className="space-y-5">
        <CollapsiblePanel id="stips-board" title="Deals with stips" icon={<ListChecks className="size-4" />} tone="amber" summary={`${deals.length} deal${deals.length === 1 ? "" : "s"} you can see`}>
          <ul className="divide-y">
            {deals.map((d) => { const deal = d.rows[0]!.deal as { customer: { first_name: string; last_name: string | null } | null } | null; return (
              <li key={d.id} className="flex flex-wrap items-center gap-2 py-3">
                <Link to="/d/$dealershipId/deals/$dealId" params={{ dealershipId, dealId: d.id }} className="mr-auto inline-flex min-h-11 items-center font-semibold hover:underline">{deal?.customer ? customerName(deal.customer) : "Deal"}</Link>
                {d.rows.map((r) => <span key={r.id} className="flex items-center gap-1 text-xs">{KIND_LABEL[r.kind as StipKind].split(" (")[0]}<StipBadge s={r.status as StipStatus} /></span>)}
              </li>); })}
            {!deals.length && <li className="py-3 text-sm text-muted-foreground">No stipulations yet. Add them from a deal.</li>}
          </ul>
        </CollapsiblePanel>
        {manager && (
          <CollapsiblePanel id="stips-settings" title="Checklist & reminder settings" icon={<Settings2 className="size-4" />} tone="blue" defaultOpen={false} summary={`${form.kinds.length} default items · reminders at ${form.hours} h · links last ${form.ttl} h · files kept ${form.retention} days`}>
            <fieldset><legend className="text-sm font-semibold">Default checklist</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">{STIP_KINDS.map((k) => (
                <label key={k} className="flex min-h-11 items-start gap-2 text-sm"><Checkbox className="mt-1" checked={form.kinds.includes(k)} onCheckedChange={(v) => setForm({ ...form, kinds: v ? [...form.kinds, k] : form.kinds.filter((x) => x !== k) })} /><span>{KIND_LABEL[k]}{KIND_NOTE[k] && <span className="block text-xs text-muted-foreground">{KIND_NOTE[k]}</span>}</span></label>))}</div>
            </fieldset>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div><Label htmlFor="s-h">D.A.I.V.E. reminders (hours after link)</Label><Input id="s-h" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} /></div>
              <div><Label htmlFor="s-t">Link lifetime (hours)</Label><Input id="s-t" type="number" min={1} max={336} value={form.ttl} onChange={(e) => setForm({ ...form, ttl: Number(e.target.value) })} /></div>
              <div><Label htmlFor="s-r">Delete files after (days)</Label><Input id="s-r" type="number" min={30} max={3650} value={form.retention} onChange={(e) => setForm({ ...form, retention: Number(e.target.value) })} /></div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Reminders follow your D.A.I.V.E. Follow-Up quiet hours and consent rules and stop when everything is uploaded or the link is turned off. They will not send until an email/text provider is connected. Check retention against your state and lender record-keeping rules.</p>
            <Button className="mt-3 min-h-11" onClick={save}>Save settings</Button>
          </CollapsiblePanel>
        )}
      </div>
    </PanelPrefsProvider>
  );
}
