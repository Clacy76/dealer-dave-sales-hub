import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bot, CalendarClock, ClipboardCheck, Clock, FileText, Inbox, ListChecks, Plug, Plus, Play, Trash2, Users, AlertTriangle, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { CH_ICON, STATUS_LABEL, STATUS_STYLE } from "./LeadFollowUpTimeline";
import { followupOverview, seedFollowupPresets, saveFollowupSettings, saveCadence, saveTemplate, enrollCustomer, setEnrollmentStatus, overrideTouch, resolveChangeRequest, runDueTouches } from "@/lib/followup/followup.functions";
import { MERGE_FIELDS, REASON_LABEL, formatOffset, planSchedule, renderTemplate, validateTemplate, type Channel, type Step } from "@/lib/followup/engine";
import { cn } from "@/lib/utils";

const when = (s: string | Date, tz?: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz, timeZoneName: tz ? "short" : undefined });
const name = (c: any) => [c?.first_name, c?.last_name].filter(Boolean).join(" ") || "Customer";
const OFFSETS = [{ m: 0, l: "Immediately" }, { m: 60, l: "1 hour" }, { m: 1440, l: "Day 1" }, { m: 4320, l: "Day 3" }, { m: 10080, l: "Day 7" }, { m: 20160, l: "Day 14" }, { m: 43200, l: "Day 30" }, { m: 86400, l: "Day 60" }, { m: 129600, l: "Day 90" }];

export function useFollowupOverview(dealershipId: string) {
  const fn = useServerFn(followupOverview);
  return useQuery({ queryKey: ["followup", dealershipId], queryFn: () => fn({ data: { dealershipId } }) });
}

export function FollowUpCommandCenter({ dealershipId, compact = false }: { dealershipId: string; compact?: boolean }) {
  const q = useFollowupOverview(dealershipId);
  const me = useQuery({ queryKey: ["me"], queryFn: async () => (await supabase.auth.getUser()).data.user?.id ?? "anon" });
  if (q.isLoading || !me.data) return <p className="text-sm text-muted-foreground" role="status">Loading Dave follow-up…</p>;
  if (q.error) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;
  const d = q.data!;
  return <PanelPrefsProvider userId={me.data}>{compact ? <Summary d={d} dealershipId={dealershipId} /> : <Full d={d} dealershipId={dealershipId} />}</PanelPrefsProvider>;
}

function counts(d: any): any {
  const c: Record<string, number> = {}; for (const t of d.touches) c[t.status] = (c[t.status] ?? 0) + 1;
  return { ...c, live: d.enrollments.filter((e: any) => e.status === "active").length, openReq: d.requests.filter((r: any) => r.status === "open").length };
}

function Kpis({ d }: { d: any }) {
  const c = counts(d);
  const items = [
    { l: "In follow-up", v: c.live, tone: "text-kpi-blue" }, { l: "Upcoming", v: c.scheduled ?? 0, tone: "text-primary" },
    { l: "Not sent (no provider)", v: c.held ?? 0, tone: "text-kpi-amber" }, { l: "Sent", v: c.sent ?? 0, tone: "text-kpi-green" },
    { l: "Skipped", v: c.skipped ?? 0, tone: "text-sidebar-foreground" }, { l: "Failed", v: c.failed ?? 0, tone: "text-destructive" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 rounded-2xl bg-sidebar p-3 text-sidebar-accent-foreground shadow-card sm:grid-cols-3 lg:grid-cols-6">
      {items.map((i) => <div key={i.l} className="rounded-xl border border-sidebar-border px-3 py-2"><p className={cn("font-display text-2xl font-bold", i.tone)}>{i.v}</p><p className="text-[11px] text-sidebar-foreground">{i.l}</p></div>)}
    </div>
  );
}

function ProviderBanner({ d }: { d: any }) {
  const p = d.providers; const ready = (p.sms || p.email) && p.liveSend;
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border p-3 text-sm", ready ? "border-kpi-green/40 bg-kpi-green/10" : "border-kpi-amber/40 bg-kpi-amber/10")}>
      {ready ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-kpi-green" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-kpi-amber" />}
      <p>{ready ? "Live sending is on for connected channels. Only consented customers with approved templates are contacted." : <><b>Test mode — nothing is sent.</b> No text or email provider is connected, so due messages are marked “Scheduled — not sent”. Phone steps only create call tasks for salespeople; Dave never places calls.</>}</p>
    </div>
  );
}

function Summary({ d, dealershipId }: { d: any; dealershipId: string }) {
  const c = counts(d); const active = d.cadences.filter((x: any) => x.active).length;
  return (
    <CollapsiblePanel id="fu-summary" title="Dave Follow-Up Command Center" icon={<Bot className="size-5" />} tone="teal"
      summary={`${active} of ${d.cadences.length || 6} cadences on · ${c.live} customers in follow-up · ${c.held ?? 0} not sent (no provider)${c.openReq ? ` · ${c.openReq} rep requests` : ""}`}
      action={<Button asChild size="sm" variant="outline"><Link to="/d/$dealershipId/follow-up" params={{ dealershipId }}>Open</Link></Button>}>
      <div className="space-y-3"><ProviderBanner d={d} /><Kpis d={d} /></div>
    </CollapsiblePanel>
  );
}

function Full({ d, dealershipId }: { d: any; dealershipId: string }) {
  const qc = useQueryClient(); const refresh = () => qc.invalidateQueries({ queryKey: ["followup", dealershipId] });
  const seed = useServerFn(seedFollowupPresets); const run = useServerFn(runDueTouches); const resolveReq = useServerFn(resolveChangeRequest);
  const mgr = d.role === "manager";
  const act = async (p: Promise<any>, ok: string | ((r: any) => string)) => { try { const r = await p; toast.success(typeof ok === "string" ? ok : ok(r)); refresh(); } catch (e) { toast.error((e as Error).message); } };
  const c = counts(d);
  return (
    <div className="space-y-4">
      <ProviderBanner d={d} />
      <Kpis d={d} />
      {mgr && d.cadences.length === 0 && (
        <div className="rounded-2xl border border-dashed p-6 text-center">
          <p className="font-display text-lg font-bold">Set up Dave's follow-up</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">Creates the six cadences (all off) and three draft templates for you to edit and approve. Nothing is enrolled or sent.</p>
          <Button className="mt-3" onClick={() => act(seed({ data: { dealershipId } }), "Presets created")}><Plus className="size-4" />Create default cadences</Button>
        </div>
      )}
      <CollapsiblePanel id="fu-queue" title="Queue & timeline" icon={<ListChecks className="size-5" />} tone="blue" summary={`${c.scheduled ?? 0} upcoming · ${c.held ?? 0} held · ${c.failed ?? 0} failed`}
        action={mgr && <Button size="sm" onClick={() => act(run({ data: { dealershipId } }), (r) => `Checked ${r.processed} due touch${r.processed === 1 ? "" : "es"}`)}><Play className="size-3.5" />Run due now</Button>}>
        <Queue d={d} dealershipId={dealershipId} mgr={mgr} act={act} />
      </CollapsiblePanel>
      {d.requests.length > 0 && (
        <CollapsiblePanel id="fu-requests" title="Salesperson change requests" icon={<Inbox className="size-5" />} tone="amber" summary={`${c.openReq} open`}>
          <ul className="divide-y text-sm">{d.requests.map((r: any) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2"><span className="font-medium">{name(r.customers)}</span><span className="flex-1 text-muted-foreground">{r.request}</span><span className="text-xs">{r.status}</span>
              {mgr && r.status === "open" && <><Button size="sm" variant="outline" onClick={() => act(resolveFn(r.id, "done"), "Marked done")}>Done</Button><Button size="sm" variant="ghost" onClick={() => act(resolveFn(r.id, "declined"), "Declined")}>Decline</Button></>}</li>))}</ul>
        </CollapsiblePanel>
      )}
      <CollapsiblePanel id="fu-enroll" title="Customers in follow-up" icon={<Users className="size-5" />} tone="violet" summary={`${c.live} active`}>
        <Enrollments d={d} dealershipId={dealershipId} mgr={mgr} act={act} />
      </CollapsiblePanel>
      <CollapsiblePanel id="fu-cadences" title="Cadences" icon={<CalendarClock className="size-5" />} tone="teal" summary={`${d.cadences.filter((x: any) => x.active).length} of ${d.cadences.length} on`}>
        <div className="space-y-3">{d.cadences.map((cad: any) => <CadenceEditor key={cad.id + cad.updated_at} cad={cad} d={d} dealershipId={dealershipId} mgr={mgr} act={act} />)}{!d.cadences.length && <p className="text-sm text-muted-foreground">No cadences yet.</p>}</div>
      </CollapsiblePanel>
      <CollapsiblePanel id="fu-templates" title="Message templates" icon={<FileText className="size-5" />} tone="green" summary={`${d.templates.filter((t: any) => t.status === "approved").length} approved · ${d.templates.filter((t: any) => t.status === "draft").length} draft`} defaultOpen={false}>
        <Templates d={d} dealershipId={dealershipId} mgr={mgr} act={act} />
      </CollapsiblePanel>
      <CollapsiblePanel id="fu-rules" title="Contact rules" icon={<Clock className="size-5" />} tone="blue" summary={d.settings ? `${d.settings.business_start.slice(0, 5)}–${d.settings.business_end.slice(0, 5)} · quiet ${d.settings.quiet_start.slice(0, 5)}–${d.settings.quiet_end.slice(0, 5)} · ${d.dealer?.timezone} · max ${d.settings.max_touches_per_week}/wk${d.settings.paused ? " · PAUSED" : ""}` : "Not set"} defaultOpen={false}>
        <Rules d={d} dealershipId={dealershipId} mgr={mgr} act={act} />
      </CollapsiblePanel>
      <CollapsiblePanel id="fu-setup" title="Provider setup checklist" icon={<Plug className="size-5" />} tone="amber" summary={`Text: ${d.providers.sms ? "connected" : "not connected"} · Email: ${d.providers.email ? "connected" : "not connected"} · Live send: ${d.providers.liveSend ? "on" : "off"}`} defaultOpen={false}>
        <Checklist d={d} />
      </CollapsiblePanel>
    </div>
  );
  function resolveFn(id: string, status: "done" | "declined") { return resolveReq({ data: { dealershipId, id, status } }); }
}

function Queue({ d, dealershipId, mgr, act }: any) {
  const ov = useServerFn(overrideTouch);
  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const rows = d.touches.filter((t: any) => (tab === "upcoming" ? ["scheduled", "held"].includes(t.status) : !["scheduled", "held"].includes(t.status)));
  return (
    <div>
      <div role="tablist" className="mb-3 inline-flex rounded-lg bg-muted p-1 text-xs">
        {(["upcoming", "history"] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("rounded-md px-3 py-1 font-semibold capitalize", tab === k && "bg-card shadow-sm")}>{k}</button>)}
      </div>
      {!rows.length ? <p className="text-sm text-muted-foreground">Nothing here.</p> : (
        <ul className="divide-y text-sm">{rows.map((t: any) => { const Icon = CH_ICON[t.channel as Channel]; return (
          <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
            <Icon className="size-4 text-muted-foreground" aria-label={t.channel} />
            <span className="w-44 shrink-0 font-medium">{when(t.scheduled_for, d.dealer?.timezone)}</span>
            <span className="min-w-28 flex-1">{name(t.customers)}</span>
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_STYLE[t.status])}>{STATUS_LABEL[t.status]}</span>
            {t.reason && <span className="text-xs text-muted-foreground">{REASON_LABEL[t.reason] ?? t.reason}</span>}
            {mgr && ["scheduled", "held"].includes(t.status) && <>
              <Button size="sm" variant="ghost" onClick={() => { const v = prompt("New time (YYYY-MM-DD HH:MM, your local time)"); if (v) { const dt = new Date(v.replace(" ", "T")); if (isNaN(+dt)) { toast.error("Invalid time"); return; } act(ov({ data: { dealershipId, touchId: t.id, action: "reschedule", scheduledFor: dt.toISOString() } }), "Rescheduled"); } }}>Reschedule</Button>
              <Button size="sm" variant="ghost" onClick={() => act(ov({ data: { dealershipId, touchId: t.id, action: "skip" } }), "Skipped")}>Skip</Button></>}
          </li>); })}</ul>
      )}
    </div>
  );
}

function Enrollments({ d, dealershipId, mgr, act }: any) {
  const enroll = useServerFn(enrollCustomer); const setSt = useServerFn(setEnrollmentStatus);
  const [cust, setCust] = useState(""); const [cad, setCad] = useState("");
  const live = d.enrollments.filter((e: any) => ["active", "paused"].includes(e.status));
  const cadName = (id: string) => d.cadences.find((x: any) => x.id === id)?.name ?? "Cadence";
  return (
    <div className="space-y-3">
      {mgr && <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (cust && cad) act(enroll({ data: { dealershipId, customerId: cust, cadenceId: cad } }), (r: any) => `Enrolled — ${r.touches} touches scheduled`); }}>
        <select aria-label="Customer" className="h-9 min-w-48 flex-1 rounded-md border bg-background px-2 text-sm" value={cust} onChange={(e) => setCust(e.target.value)}><option value="">Choose customer…</option>{d.customers.map((c: any) => <option key={c.id} value={c.id}>{name(c)}{c.phone || c.email ? "" : " (no contact info)"}</option>)}</select>
        <select aria-label="Cadence" className="h-9 min-w-48 rounded-md border bg-background px-2 text-sm" value={cad} onChange={(e) => setCad(e.target.value)}><option value="">Choose cadence…</option>{d.cadences.filter((x: any) => x.active).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <Button type="submit" size="sm" disabled={!cust || !cad}><Plus className="size-4" />Enroll</Button>
      </form>}
      {!live.length ? <p className="text-sm text-muted-foreground">No customers in follow-up.</p> : (
        <ul className="divide-y text-sm">{live.map((e: any) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2 py-2"><span className="flex-1 font-medium">{name(e.customers)}</span><span className="text-muted-foreground">{cadName(e.cadence_id)}</span><span className="text-xs capitalize">{e.status}</span>
            {e.status === "active" ? <Button size="sm" variant="outline" onClick={() => act(setSt({ data: { dealershipId, enrollmentId: e.id, status: "paused" } }), "Paused")}>Pause</Button>
              : <Button size="sm" variant="outline" onClick={() => act(setSt({ data: { dealershipId, enrollmentId: e.id, status: "active" } }), "Resumed")}>Resume</Button>}
            {mgr && <Button size="sm" variant="ghost" onClick={() => act(setSt({ data: { dealershipId, enrollmentId: e.id, status: "stopped" } }), "Stopped")}>Stop</Button>}</li>))}</ul>
      )}
      <p className="text-xs text-muted-foreground">Dave stops automatically when the customer replies, texts STOP/UNSUBSCRIBE, is marked sold or lost, or a salesperson takes over the conversation.</p>
    </div>
  );
}

function CadenceEditor({ cad, d, dealershipId, mgr, act }: any) {
  const save = useServerFn(saveCadence);
  const [steps, setSteps] = useState<Step[]>(cad.steps); const [active, setActive] = useState<boolean>(cad.active);
  const tz = d.dealer?.timezone ?? "UTC";
  const hours = { businessStart: d.settings?.business_start ?? "09:00", businessEnd: d.settings?.business_end ?? "19:00", quietStart: d.settings?.quiet_start ?? "20:00", quietEnd: d.settings?.quiet_end ?? "09:00" };
  const preview = useMemo(() => { try { return planSchedule(new Date(), steps, tz, hours); } catch { return []; } }, [steps, tz]);
  const upd = (i: number, p: Partial<Step>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const tpls = (ch: Channel) => d.templates.filter((t: any) => t.channel === ch);
  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
        <span className={cn("size-2.5 rounded-full", active ? "bg-kpi-green" : "bg-muted-foreground/40")} />
        <span className="flex-1 font-semibold">{cad.name}</span>
        <span className="hidden text-xs text-muted-foreground sm:inline">{steps.map((s) => `${formatOffset(s.offsetMinutes)} ${s.channel}`).join(" → ")}</span>
        <span className="text-xs font-semibold">{active ? "On" : "Off"}</span>
      </summary>
      <div className="space-y-3 border-t p-3">
        <div className="flex items-center gap-2"><Switch id={`a-${cad.id}`} checked={active} onCheckedChange={setActive} disabled={!mgr} /><Label htmlFor={`a-${cad.id}`}>Cadence on</Label></div>
        <ol className="space-y-2">{steps.map((s, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-6 text-muted-foreground">{i + 1}.</span>
            <select aria-label="When" disabled={!mgr} className="h-8 rounded-md border bg-background px-2" value={s.offsetMinutes} onChange={(e) => upd(i, { offsetMinutes: Number(e.target.value) })}>
              {[...OFFSETS, ...(OFFSETS.some((o) => o.m === s.offsetMinutes) ? [] : [{ m: s.offsetMinutes, l: formatOffset(s.offsetMinutes) }])].map((o) => <option key={o.m} value={o.m}>{o.l}</option>)}</select>
            <select aria-label="Channel" disabled={!mgr} className="h-8 rounded-md border bg-background px-2" value={s.channel} onChange={(e) => upd(i, { channel: e.target.value as Channel, templateId: tpls(e.target.value as Channel)[0]?.id ?? null })}>
              <option value="sms">Text{d.providers.sms ? "" : " (not connected)"}</option><option value="email">Email{d.providers.email ? "" : " (not connected)"}</option><option value="phone">Call task for salesperson</option></select>
            <select aria-label="Template" disabled={!mgr} className="h-8 min-w-40 flex-1 rounded-md border bg-background px-2" value={s.templateId ?? ""} onChange={(e) => upd(i, { templateId: e.target.value || null })}>
              <option value="">No template (will be skipped)</option>{tpls(s.channel).map((t: any) => <option key={t.id} value={t.id}>{t.name}{t.status === "approved" ? "" : " — draft"}</option>)}</select>
            {preview[i] && <span className="text-xs text-muted-foreground">if started now → {when(preview[i].scheduledFor, tz)}</span>}
            {mgr && steps.length > 1 && <Button size="icon" variant="ghost" aria-label="Remove step" onClick={() => setSteps(steps.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>}
          </li>))}</ol>
        {mgr && <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={steps.length >= 12} onClick={() => setSteps([...steps, { offsetMinutes: (steps.at(-1)?.offsetMinutes ?? 0) + 1440, channel: "email", templateId: tpls("email")[0]?.id ?? null }])}><Plus className="size-4" />Add step</Button>
          <Button size="sm" onClick={() => act(save({ data: { dealershipId, id: cad.id, active, steps } }), "Cadence saved")}>Save cadence</Button></div>}
        <p className="text-xs text-muted-foreground">Times shown are in {tz}, moved out of quiet and closed hours. Changes apply to new enrollments.</p>
      </div>
    </details>
  );
}

function Templates({ d, dealershipId, mgr, act }: any) {
  const save = useServerFn(saveTemplate);
  const [edit, setEdit] = useState<any>(null);
  const errs = edit ? validateTemplate(`${edit.subject ?? ""} ${edit.body}`) : [];
  const sample = { first_name: "Jordan", vehicle: "2024 Honda Accord", dealer_name: d.dealer?.name, dealer_phone: d.dealer?.phone, rep_name: "Your salesperson" };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ul className="space-y-2">{d.templates.map((t: any) => { const Icon = CH_ICON[t.channel as Channel]; return (
        <li key={t.id}><button onClick={() => setEdit({ ...t })} className={cn("flex w-full items-center gap-2 rounded-lg border p-2 text-left text-sm hover:border-primary", edit?.id === t.id && "border-primary")}>
          <Icon className="size-4" /><span className="flex-1 font-medium">{t.name}</span>
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", t.status === "approved" ? "bg-kpi-green/15 text-kpi-green" : "bg-kpi-amber/20 text-kpi-amber")}>{t.status === "approved" ? "Approved" : "Draft — won't send"}</span></button></li>); })}
        {mgr && <li><Button size="sm" variant="outline" onClick={() => setEdit({ name: "", channel: "sms", subject: "", body: "" })}><Plus className="size-4" />New template</Button></li>}
      </ul>
      {edit && <div className="space-y-2 rounded-xl border p-3">
        <Input aria-label="Template name" placeholder="Name" value={edit.name} disabled={!mgr} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
        <select aria-label="Template channel" disabled={!mgr || !!edit.id} className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={edit.channel} onChange={(e) => setEdit({ ...edit, channel: e.target.value })}><option value="sms">Text</option><option value="email">Email</option><option value="phone">Call task script</option></select>
        {edit.channel === "email" && <Input aria-label="Subject" placeholder="Subject" value={edit.subject ?? ""} disabled={!mgr} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} />}
        <Textarea aria-label="Message" rows={5} value={edit.body} disabled={!mgr} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
        <p className="text-xs text-muted-foreground">Fields: {MERGE_FIELDS.map((f) => `{${f}}`).join(" ")} — only facts from the customer record are filled in.</p>
        {errs.map((e) => <p key={e} className="text-xs text-destructive">{e}</p>)}
        <div className="rounded-lg bg-muted/60 p-2 text-xs"><p className="font-semibold">Preview (sample customer)</p><p className="whitespace-pre-wrap">{renderTemplate(edit.body || "…", edit.channel, sample)}</p></div>
        {mgr && <div className="flex gap-2"><Button size="sm" variant="outline" disabled={!!errs.length || !edit.name || !edit.body} onClick={() => act(save({ data: { dealershipId, id: edit.id, name: edit.name, channel: edit.channel, subject: edit.subject || null, body: edit.body, approve: false } }), "Saved as draft").then(() => setEdit(null))}>Save draft</Button>
          <Button size="sm" disabled={!!errs.length || !edit.name || !edit.body} onClick={() => act(save({ data: { dealershipId, id: edit.id, name: edit.name, channel: edit.channel, subject: edit.subject || null, body: edit.body, approve: true } }), "Approved").then(() => setEdit(null))}><ClipboardCheck className="size-4" />Approve</Button></div>}
      </div>}
    </div>
  );
}

function Rules({ d, dealershipId, mgr, act }: any) {
  const save = useServerFn(saveFollowupSettings);
  const s = d.settings ?? { business_start: "09:00", business_end: "19:00", quiet_start: "20:00", quiet_end: "09:00", max_touches_per_week: 3, paused: false, reps_can_pause: true };
  const [f, setF] = useState<any>({ ...s, business_start: s.business_start.slice(0, 5), business_end: s.business_end.slice(0, 5), quiet_start: s.quiet_start.slice(0, 5), quiet_end: s.quiet_end.slice(0, 5) });
  const T = (k: string, l: string) => <label className="text-xs font-medium">{l}<Input type="time" disabled={!mgr} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">All times are the dealership's local time ({d.dealer?.timezone}). Change the timezone in Settings.</p>
      <div className="grid gap-3 sm:grid-cols-4">{T("business_start", "Business opens")}{T("business_end", "Business closes")}{T("quiet_start", "Quiet hours start")}{T("quiet_end", "Quiet hours end")}</div>
      <label className="block max-w-48 text-xs font-medium">Max touches per customer per week<Input type="number" min={1} max={14} disabled={!mgr} value={f.max_touches_per_week} onChange={(e) => setF({ ...f, max_touches_per_week: Number(e.target.value) })} /></label>
      <div className="flex flex-wrap gap-6">
        <div className="flex items-center gap-2"><Switch id="fu-paused" checked={f.paused} disabled={!mgr} onCheckedChange={(v) => setF({ ...f, paused: v })} /><Label htmlFor="fu-paused">Pause all Dave follow-up</Label></div>
        <div className="flex items-center gap-2"><Switch id="fu-reps" checked={f.reps_can_pause} disabled={!mgr} onCheckedChange={(v) => setF({ ...f, reps_can_pause: v })} /><Label htmlFor="fu-reps">Salespeople may pause/resume their own leads</Label></div>
      </div>
      {mgr && <Button size="sm" onClick={() => act(save({ data: { dealershipId, ...f, max_touches_per_week: Number(f.max_touches_per_week) } }), "Rules saved")}>Save rules</Button>}
    </div>
  );
}

function Checklist({ d }: { d: any }) {
  const items = [
    { ok: d.providers.sms, t: "Text messages: add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER (a registered 10DLC or toll-free number with approved A2P campaign) as secrets." },
    { ok: d.providers.email, t: "Email: add RESEND_API_KEY and FOLLOWUP_FROM_EMAIL on a verified sending domain, with the dealership's physical mailing address in templates (CAN-SPAM)." },
    { ok: false, t: "Inbound replies: connect the provider's reply webhook so customer replies and STOP land in Conversations (replies logged by staff already stop Dave)." },
    { ok: false, t: "Automatic runs: add a scheduled job that runs the due queue every 15 minutes (until then, use “Run due now”)." },
    { ok: d.providers.liveSend, t: "Owner approval: set FOLLOWUP_LIVE_SEND=true only after legal review of templates and consent capture. Until then everything stays “Scheduled — not sent”." },
    { ok: false, t: "Phone: Dave never places calls. Automated calling would need a separately approved telephony provider and review." },
  ];
  return <ol className="space-y-2 text-sm">{items.map((i, n) => <li key={n} className="flex gap-2">{i.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-kpi-green" /> : <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border text-[10px]">{n + 1}</span>}<span>{i.t}</span></li>)}</ol>;
}

