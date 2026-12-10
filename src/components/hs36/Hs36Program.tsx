import { useEffect, useState } from "react";
import { DEALERSHIP_ROLE_ORDER } from "@/lib/team/roles";
import type { DealershipRole } from "@/lib/modules";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Settings2, BarChart3, ListChecks } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { Hs36Status, HS36_NAME } from "./Hs36Gift";
import { ROLE_LABELS } from '@/lib/modules';

const STAGES = [["approved", "Deal approved"], ["sold", "Sold / delivered"]] as const;
const ROLES = DEALERSHIP_ROLE_ORDER.map((role) => [role, ROLE_LABELS[role]] as const);

export function Hs36Program({ dealershipId, me, owner }: { dealershipId: string; me: string; owner: boolean }) {
  const qc = useQueryClient();
  const prog = useQuery({ queryKey: ["hs36-prog", dealershipId], queryFn: async () => (await supabase.from("hs36_programs").select("*").eq("dealership_id", dealershipId).maybeSingle()).data });
  const stats = useQuery({ queryKey: ["hs36-dash", dealershipId], queryFn: async () => { const { data, error } = await supabase.rpc("hs36_retention_stats", { _dealership: dealershipId }); if (error) throw error; return data?.[0]; } });
  const list = useQuery({ queryKey: ["hs36-list", dealershipId], queryFn: async () => (await supabase.from("hs36_invitations").select("id, status, expires_at, created_at, gift_months, channel, share_with_dealer, customer:customers(first_name, last_name)").eq("dealership_id", dealershipId).order("created_at", { ascending: false }).limit(50)).data ?? [] });
  const [f, setF] = useState({ enabled: false, months: 6, approved: false, stages: ["sold"] as string[], roles: ["owner", "sales_manager", "consultant"] as string[], days: 14, note: "" });
  useEffect(() => { const p = prog.data; if (p) setF({ enabled: p.enabled, months: p.gift_months, approved: p.gift_commercially_approved, stages: p.eligible_stages, roles: p.gift_roles, days: p.invite_days, note: p.welcome_note }); }, [prog.data]);
  const save = async () => {
    const { error } = await supabase.from("hs36_programs").upsert({ dealership_id: dealershipId, enabled: f.enabled, gift_months: f.months, gift_commercially_approved: f.approved, eligible_stages: f.stages, gift_roles: f.roles as DealershipRole[], invite_days: f.days, welcome_note: f.note, updated_by: me, updated_at: new Date().toISOString() });
    if (error) { toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: me, action: "hs36.program_saved", entity: "hs36_program", entity_id: dealershipId, details: { enabled: f.enabled, gift_months: f.months, approved: f.approved, stages: f.stages, roles: f.roles } });
    toast.success("Program saved"); qc.invalidateQueries({ queryKey: ["hs36-prog", dealershipId] });
  };
  const toggle = (arr: string[], v: string, on: boolean) => on ? [...new Set([...arr, v])] : arr.filter((x) => x !== v);
  const s = stats.data;
  const tiles = s ? [["Invited", s.invited, "bg-kpi-blue/15 text-kpi-blue"], ["Open", s.open_invites, "bg-kpi-amber/20 text-kpi-amber"], ["Accepted", s.accepted, "bg-kpi-green/15 text-kpi-green"], ["Sharing with you", s.sharing_with_dealer, "bg-kpi-teal/15 text-kpi-teal"], ["Vehicle linked", s.vehicle_linked, "bg-kpi-purple/15 text-kpi-purple"], ["Marketplace referrals", s.marketplace_referrals, "bg-kpi-blue/15 text-kpi-blue"]] as const : [];

  return (
    <PanelPrefsProvider userId={me}>
      <div className="space-y-5">
        <CollapsiblePanel id="hs36-stats" title="Retention dashboard" icon={<BarChart3 className="size-4" />} tone="teal" summary={s ? `${s.invited} invited · ${s.accepted} accepted · ${s.declined} declined · ${s.expired} expired` : "Loading…"}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{tiles.map(([l, n, c]) => <div key={l} className={`rounded-xl p-3 ${c}`}><p className="font-display text-2xl font-bold">{String(n)}</p><p className="text-[11px] font-semibold uppercase">{l}</p></div>)}</div>
          <p className="mt-3 text-xs text-muted-foreground">Counts only. "Marketplace referrals" counts clicks from accepted members' welcome page to the DealerIQ Marketplace; trade or sale outcomes aren't reported back yet. Membership is not marketing permission — follow-up still uses each customer's own consent.</p>
        </CollapsiblePanel>
        <CollapsiblePanel id="hs36-program" title="Gift program" icon={<Settings2 className="size-4" />} tone="blue" summary={prog.data?.enabled ? `On · ${prog.data.gift_commercially_approved ? `${prog.data.gift_months} months complimentary` : "no complimentary period approved"}` : "Off"}>
          {!owner && <p className="mb-3 rounded-lg bg-muted px-3 py-2 text-xs">Only the dealership owner can change these settings.</p>}
          <fieldset disabled={!owner} className="space-y-3 text-sm">
            <label className="flex items-center gap-2"><Switch checked={f.enabled} onCheckedChange={(v) => setF({ ...f, enabled: v })} />Program on — staff can send {HS36_NAME} invitations</label>
            <div className="flex flex-wrap items-end gap-3">
              <div><Label htmlFor="hs-m">Complimentary months</Label><Input id="hs-m" type="number" min={0} max={24} value={f.months} onChange={(e) => setF({ ...f, months: Math.max(0, Math.min(24, Number(e.target.value))) })} className="w-28" /></div>
              <div><Label htmlFor="hs-d">Invite expires after (days)</Label><Input id="hs-d" type="number" min={1} max={30} value={f.days} onChange={(e) => setF({ ...f, days: Math.max(1, Math.min(30, Number(e.target.value))) })} className="w-28" /></div>
            </div>
            <label className="flex items-start gap-2"><Switch checked={f.approved} onCheckedChange={(v) => setF({ ...f, approved: v })} /><span>I confirm this complimentary period is commercially approved with HarborShield. Until checked, invitations carry no free months.</span></label>
            <fieldset><legend className="font-medium">Eligible deal stages</legend><div className="mt-1 flex gap-4">{STAGES.map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={f.stages.includes(k)} onChange={(e) => setF({ ...f, stages: toggle(f.stages, k, e.target.checked) })} />{l}</label>)}</div></fieldset>
            <fieldset><legend className="font-medium">Who can gift</legend><div className="mt-1 flex flex-wrap gap-4">{ROLES.map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={f.roles.includes(k)} onChange={(e) => setF({ ...f, roles: toggle(f.roles, k, e.target.checked) })} />{l}</label>)}</div></fieldset>
            <div><Label htmlFor="hs-n">Program note (internal)</Label><Textarea id="hs-n" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={500} /></div>
            <Button onClick={save} disabled={!f.stages.length || !f.roles.length}>Save program</Button>
          </fieldset>
        </CollapsiblePanel>
        <CollapsiblePanel id="hs36-list" title="Invitations" icon={<ListChecks className="size-4" />} tone="violet" defaultOpen={false} summary={`${list.data?.length ?? 0} most recent`}>
          <ul className="divide-y text-sm">{list.data?.map((i) => <li key={i.id} className="flex flex-wrap items-center gap-2 py-2"><span className="font-medium">{i.customer?.first_name} {i.customer?.last_name}</span><Hs36Status s={i.status} expiresAt={i.expires_at} /><span className="text-xs text-muted-foreground">{i.channel} · {new Date(i.created_at).toLocaleDateString()}{i.gift_months ? ` · ${i.gift_months} mo gift` : ""}{i.status === "accepted" ? ` · shares with dealer: ${i.share_with_dealer ? "yes" : "no"}` : ""}</span></li>)}</ul>
          {!list.data?.length && <p className="text-sm text-muted-foreground">No invitations yet.</p>}
        </CollapsiblePanel>
      </div>
    </PanelPrefsProvider>
  );
}
