import { alertTarget } from "@/lib/crm/handoff-presence";
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, BellOff, Car, CheckCheck, FileText, MessageSquare, Siren, Smartphone, UserPlus, CalendarDays, ClipboardList } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { alertsQuery, FILTERS, KIND_LABEL, MUTABLE, matches, type Alert, type Filter } from "@/lib/alerts/alerts";

const ICON: Record<string, typeof Bell> = { qr_scan: Car, dave_started: MessageSquare, lead: UserPlus, customer_message: MessageSquare, handoff: Siren, handoff_escalation: Siren, appointment: CalendarDays, followup_overdue: ClipboardList, deal_approval: FileText, manager_task: ClipboardList, stip_upload: FileText };
const when = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function AlertInbox({ dealershipId, userId }: { dealershipId: string; userId: string }) {
  const qc = useQueryClient(); const navigate = useNavigate();
  const q = useQuery(alertsQuery(dealershipId));
  const [filter, setFilter] = useState<Filter>("all");
  const [showPrefs, setShowPrefs] = useState(false);
  const items = q.data?.items ?? []; const unread = q.data?.unread ?? 0;
  const urgent = items.some((a) => !a.read_at && a.priority === "high");
  const refresh = () => qc.invalidateQueries({ queryKey: ["alerts", dealershipId] });
  const markRead = async (ids: string[] | null) => { const { error } = await supabase.rpc("alerts_mark_read", { _d: dealershipId, _ids: ids as string[] }); if (error) toast.error(error.message); refresh(); };
  const open = async (a: Alert) => { if (!a.read_at) await markRead([a.id]); const t = alertTarget(a); if (t?.kind === "thread") navigate({ to: "/d/$dealershipId/conversations", params: { dealershipId: t.dealershipId }, search: { conversation: t.conversation } }); else if (t) navigate({ to: t.to }); };
  const claim = async (a: Alert) => {
    const { error } = await supabase.rpc("claim_handoff", { _conversation_id: a.entity_id! });
    if (error) toast.error(error.message); else { toast.success("Handoff claimed — it's yours"); await markRead([a.id]); qc.invalidateQueries({ queryKey: ["myday", dealershipId] }); }
  };
  const shown = items.filter((a) => matches(a, filter));

  return (
    <div id="panel-alerts" className="scroll-mt-4">
      <CollapsiblePanel id="alerts" title="Live alerts" icon={<Bell className="size-4" />} tone="amber" urgent={urgent}
        summary={unread ? `${unread} unread${urgent ? " · urgent handoff or approval" : ""}` : "You're all caught up"}
        action={unread > 0 ? <Button size="sm" variant="ghost" onClick={() => markRead(null)}><CheckCheck className="mr-1 size-4" />Mark all read</Button> : undefined}>
        <div className="space-y-3">
          <div role="tablist" aria-label="Filter alerts" className="flex flex-wrap gap-1">
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
                className={cn("rounded-full border px-3 py-1 text-xs font-semibold", filter === f ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>{FILTERS[f]}</button>
            ))}
          </div>
          {q.isLoading ? <p className="text-sm text-muted-foreground">Loading alerts…</p> : shown.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">No alerts here.</p> : (
            <ul className="max-h-[28rem] space-y-1.5 overflow-y-auto pr-1">
              {shown.map((a) => { const I = ICON[a.kind] ?? Bell; return (
                <li data-crm-surface={a.priority === "high" && !a.read_at ? "urgent-entry" : "entry"} key={a.id} className={cn("flex items-start gap-3 rounded-xl border p-3", !a.read_at ? "bg-primary/5" : "bg-card opacity-80", a.priority === "high" && !a.read_at && "border-destructive/50")}>
                  <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg", a.priority === "high" ? "bg-destructive/15 text-destructive" : "bg-muted")}><I className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-semibold">{!a.read_at && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}{a.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{a.body}</p>
                    <p className="text-[11px] text-muted-foreground"><time dateTime={a.event_at}>{when(a.event_at)}</time></p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {a.kind === "handoff" && a.entity_id && !a.read_at && <Button size="sm" onClick={() => claim(a)}>Claim handoff</Button>}
                      {a.link_path && <Button size="sm" variant="outline" onClick={() => open(a)}>Open</Button>}
                      {!a.read_at && <Button size="sm" variant="ghost" onClick={() => markRead([a.id])}>Mark read</Button>}
                    </div>
                  </div>
                </li>
              ); })}
            </ul>
          )}
          <button className="text-xs font-semibold text-primary underline" onClick={() => setShowPrefs(!showPrefs)} aria-expanded={showPrefs}>{showPrefs ? "Hide" : "My alert settings"}</button>
          {showPrefs && <Prefs dealershipId={dealershipId} userId={userId} />}
        </div>
      </CollapsiblePanel>
    </div>
  );
}

function Prefs({ dealershipId, userId }: { dealershipId: string; userId: string }) {
  const qc = useQueryClient();
  const key = ["alert-prefs", dealershipId, userId];
  const p = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from("alert_prefs").select("muted_kinds,quiet_start,quiet_end").eq("dealership_id", dealershipId).eq("user_id", userId).maybeSingle();
    if (error) throw error; return data ?? { muted_kinds: [] as string[], quiet_start: null as string | null, quiet_end: null as string | null };
  } });
  const save = async (patch: Partial<{ muted_kinds: string[]; quiet_start: string | null; quiet_end: string | null }>) => {
    const next = { ...p.data!, ...patch };
    const { error } = await supabase.from("alert_prefs").upsert({ user_id: userId, dealership_id: dealershipId, ...next, updated_at: new Date().toISOString() });
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: key });
  };
  if (!p.data) return null;
  const muted = new Set(p.data.muted_kinds);
  return (
    <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
      <ul className="grid gap-2 sm:grid-cols-2">
        {MUTABLE.map((k) => (
          <li key={k} className="flex items-center justify-between gap-2 text-sm">
            <Label htmlFor={`m-${k}`}>{KIND_LABEL[k]}</Label>
            <Switch id={`m-${k}`} checked={!muted.has(k)} onCheckedChange={(on) => { const s = new Set(muted); on ? s.delete(k) : s.add(k); save({ muted_kinds: [...s] }); }} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Handoff requests, unclaimed-handoff escalations and deal approvals always come through.</p>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <div><Label htmlFor="qs" className="text-xs">Quiet from</Label><Input id="qs" type="time" defaultValue={p.data.quiet_start?.slice(0, 5) ?? ""} onBlur={(e) => save({ quiet_start: e.target.value || null })} /></div>
        <div><Label htmlFor="qe" className="text-xs">until</Label><Input id="qe" type="time" defaultValue={p.data.quiet_end?.slice(0, 5) ?? ""} onBlur={(e) => save({ quiet_end: e.target.value || null })} /></div>
        <p className="flex-1 text-xs text-muted-foreground">Quiet hours will silence phone alerts once they're set up; alerts still collect here.</p>
      </div>
      <div className="flex gap-2 rounded-lg border border-dashed p-2 text-xs">
        <Smartphone className="size-4 shrink-0 text-kpi-amber" />
        <span><b>Phone & browser push: not set up.</b> No push service is connected yet, so DealerIQ won't ask for notification permission. On iPhone, push will only work after adding DealerIQ to the Home Screen (iOS 16.4+).</span>
        <BellOff className="sr-only" />
      </div>
    </div>
  );
}
