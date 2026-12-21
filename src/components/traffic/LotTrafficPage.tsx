import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Radio, Repeat, UserCheck, UserX, Flame, Car, ChevronRight, Settings2, Footprints } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { isDealerManager } from "@/lib/team/roles";
import { GATE_SOURCES, GUEST_MODES, GUEST_SOURCES, MODE_HELP, SOURCE_LABEL, engagedLabel, funnel, interestReasons, isLive, placementLabel, readServiceTraffic, type GuestSource } from "@/lib/traffic/traffic";
import { SERVICE_QR_TRAFFIC_READY } from "@/lib/release-gates";
import { ServiceQrTraffic } from "./ServiceQrTraffic";
import { RANGES, REFRESH_MS, SHOWS, guestSettingsQuery, saveGuestSettings, trafficDetailQuery, trafficSessionsQuery, trafficSummaryQuery, type GuestSettings, type RangeKey, type Show, type TrafficSearch } from "@/lib/traffic/queries";

const sel = "h-10 rounded-md border border-input bg-background px-2 text-sm";
const when = (at: string) => new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const SHOW_LABEL: Record<Show, string> = { live: "Live now", returning: "Returning", identified: "Identified", unconverted: "Not yet identified", high: "High interest" };
const EVENT_LABEL: Record<string, string> = { open: "Opened the QR link", vehicle_view: "Viewed a vehicle", exchange: "Asked D.A.V.E. a question", gate_shown: "Shown the save-conversation prompt", keep_browsing: "Chose to keep browsing", save_started: "Started saving the conversation", salesperson_request: "Asked for a salesperson", identified: "Verified email and became a lead" };

/** Management only. The page is hidden from other roles here, and the database refuses them regardless. */
export function LotTrafficPage({ dealershipId, search }: { dealershipId: string; search: TrafficSearch }) {
  const { roles, platformAdmin } = useWorkspace(dealershipId);
  const allowed = isDealerManager(roles) || platformAdmin;
  const navigate = useNavigate();
  const range: RangeKey = search.range ?? "7d";
  const summary = useQuery({ ...trafficSummaryQuery(dealershipId, range), enabled: allowed });
  const sessions = useQuery({ ...trafficSessionsQuery(dealershipId, { range, source: search.source, show: search.show === "high" ? undefined : search.show }), enabled: allowed });
  const team = useQuery({ ...teamQuery(dealershipId), enabled: allowed });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), REFRESH_MS); return () => clearInterval(t); }, []);
  if (!allowed) return <div className="mx-auto max-w-3xl rounded-xl border bg-card p-6"><h1 className="font-display text-xl font-bold">Digital Lot Traffic</h1><p className="mt-2 text-sm text-muted-foreground">This page is for dealership management. Ask an owner or manager if you need this information.</p></div>;

  function go(patch: { [K in keyof TrafficSearch]?: TrafficSearch[K] | undefined }) {
    const m = { ...search, ...patch }; const next: TrafficSearch = {};
    if (m.range && m.range !== "7d") next.range = m.range;
    if (m.source) next.source = m.source;
    if (m.show) next.show = m.show;
    if (m.guest) next.guest = m.guest;
    void navigate({ to: "/d/$dealershipId/lot-traffic", params: { dealershipId }, search: next, replace: !("guest" in patch) });
  }
  const nameOf = (id: string | null) => { if (!id) return "No salesperson"; const p = (team.data ?? []).find((m) => m.user_id === id)?.profile; return p?.full_name || p?.email || "Teammate"; };
  const t = summary.data;
  const service = SERVICE_QR_TRAFFIC_READY ? readServiceTraffic(t?.service) : null;
  const place = (r: { id: string; source: string }) => (r.source === "service_qr" ? ` · ${placementLabel(sessions.data?.placements.get(r.id))}` : "");
  const all = sessions.data?.rows ?? [];
  const rows = search.show === "high" ? all.filter((r) => interestReasons(r).high) : all;
  const veh = (id: string | null) => (id ? sessions.data?.vehicles.get(id) ?? null : null);
  const tiles: [string, number | undefined, typeof Radio, string, Show | null][] = [
    ["Guests", t?.sessions, Footprints, "bg-kpi-blue/12 text-kpi-blue", null], ["Live now", t?.live, Radio, "bg-kpi-green/15 text-kpi-green", "live"],
    ["Returning", t?.returning, Repeat, "bg-kpi-purple/12 text-kpi-purple", "returning"], ["Identified", t?.identified, UserCheck, "bg-kpi-teal/15 text-kpi-teal", "identified"],
    ["Not yet identified", t?.unconverted, UserX, "bg-kpi-amber/20 text-kpi-amber", "unconverted"],
  ];
  return (
    <div className="mx-auto max-w-[1400px] space-y-4 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">Management · Guests on the lot</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold">Digital Lot Traffic</h1>
          <p className="text-xs text-muted-foreground">Real QR openings at this store only. Refreshes every {REFRESH_MS / 1000} seconds. Guests are anonymous until they verify their email.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Period" className={sel} value={range} onChange={(e) => go({ range: e.target.value as RangeKey })}>{(Object.keys(RANGES) as RangeKey[]).map((k) => <option key={k} value={k}>{RANGES[k].label}</option>)}</select>
          <select aria-label="QR source" className={sel} value={search.source ?? ""} onChange={(e) => go({ source: (e.target.value || undefined) as GuestSource | undefined })}><option value="">All QR sources</option>{GUEST_SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</select>
          <select aria-label="Show guests" className={sel} value={search.show ?? ""} onChange={(e) => go({ show: (e.target.value || undefined) as Show | undefined })}><option value="">All guests</option>{SHOWS.map((s) => <option key={s} value={s}>{SHOW_LABEL[s]}</option>)}</select>
        </div>
      </header>
      {summary.isError && <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive">{summary.error.message}</p>}

      <dl aria-label="Guest tallies" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value, Icon, chip, show]) => <div key={label} className="rounded-xl border bg-card p-3 shadow-sm">
          <dt className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><span className={cn("grid size-7 place-items-center rounded-lg", chip)}><Icon className="size-4" /></span>{label}</dt>
          <dd className="mt-1 flex items-end justify-between gap-2"><span className="font-display text-2xl font-extrabold">{value ?? "—"}</span>{show && <button type="button" onClick={() => go({ show })} className="min-h-9 text-xs font-semibold text-primary underline-offset-2 hover:underline">View</button>}</dd>
        </div>)}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="funnel-h" className="rounded-xl border bg-card p-4 shadow-sm">
          <h2 id="funnel-h" className="font-display text-sm font-bold">From QR scan to verified lead</h2>
          {t && t.sessions > 0 ? <ol className="mt-3 space-y-2">{funnel(t).map((s) => <li key={s.label}>
            <div className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate">{s.label}</span><span className="shrink-0 font-semibold">{s.count} <span className="font-normal text-muted-foreground">· {s.pct}%</span></span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${s.pct}%` }} /></div>
          </li>)}</ol> : <p className="mt-3 text-sm text-muted-foreground">{summary.isLoading ? "Loading…" : "No QR openings recorded in this period yet."}</p>}
          {t && t.sessions > 0 && <p className="mt-3 text-xs text-muted-foreground">By source: {(service ? GUEST_SOURCES : GATE_SOURCES).map((s) => `${SOURCE_LABEL[s]} ${t.by_source[s] ?? 0}`).join(" · ")}{service ? "" : " · Service QR not counted separately yet"}. {t.salesperson} asked for a salesperson.</p>}
          <p className="mt-2 text-xs text-muted-foreground">After-hours traffic isn't shown because store opening hours aren't saved in DealerIQ yet.</p>
        </section>
        <section aria-labelledby="top-h" className="rounded-xl border bg-card p-4 shadow-sm">
          <h2 id="top-h" className="font-display text-sm font-bold">Top vehicles</h2>
          {t?.top_vehicles.length ? <ol className="mt-3 divide-y">{t.top_vehicles.map((v) => <li key={v.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2 text-sm">
            <Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: v.id }} className="min-w-0"><span className="block truncate font-semibold text-primary underline-offset-2 hover:underline">{v.title || "Vehicle no longer in inventory"}</span><span className="block truncate text-xs text-muted-foreground">{[v.stock && `Stock ${v.stock}`, v.vin && `VIN …${v.vin.slice(-6)}`].filter(Boolean).join(" · ") || "No stock number"}</span></Link>
            <span className="shrink-0 text-right text-xs"><span className="block font-semibold">{v.guests} {v.guests === 1 ? "guest" : "guests"}</span><span className="text-muted-foreground">{v.questions} {v.questions === 1 ? "question" : "questions"}</span></span>
          </li>)}</ol> : <p className="mt-3 text-sm text-muted-foreground">{summary.isLoading ? "Loading…" : "No vehicle has been opened in this period yet."}</p>}
        </section>
      </div>

      <ServiceQrTraffic data={service} loading={summary.isLoading} onView={() => go({ source: "service_qr" })} />

      <section aria-labelledby="guests-h" className="rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"><h2 id="guests-h" className="font-display text-sm font-bold">Guests{search.show ? ` · ${SHOW_LABEL[search.show]}` : ""}</h2><p className="text-xs text-muted-foreground">{sessions.isFetching ? "Refreshing…" : `${rows.length} shown${sessions.data?.capped ? " (latest 200 only; narrow the period for more)" : ""}`}</p></div>
        {sessions.isError ? <p role="alert" className="p-4 text-sm text-destructive">{sessions.error.message}</p> : !rows.length ? <p className="p-4 text-sm text-muted-foreground">{sessions.isLoading ? "Loading…" : all.length ? "No guests match this filter." : search.source === "service_qr" && !service ? "Service QR guests are not counted separately yet; service sign openings appear under Showroom QR." : "No guests yet. A guest appears here when someone opens a vehicle, showroom, service or lanyard QR link."}</p>
        : <ul className="divide-y">{rows.map((r) => { const hi = interestReasons(r); const v = veh(r.last_vehicle_id); return (
          <li key={r.id}><button type="button" onClick={() => go({ guest: r.id })} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring">
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                <span className="truncate">{v?.title ?? (r.source === "vehicle_qr" ? "Vehicle" : SOURCE_LABEL[r.source as GuestSource] ?? "QR link")}</span>
                {isLive(r, now) && <span className="rounded-full bg-kpi-green/15 px-2 py-0.5 text-[11px] font-bold text-kpi-green">Live</span>}
                {r.visit_number > 1 && <span className="rounded-full bg-kpi-purple/12 px-2 py-0.5 text-[11px] font-bold text-kpi-purple">Visit {r.visit_number}</span>}
                {r.customer_id ? <span className="rounded-full bg-kpi-teal/15 px-2 py-0.5 text-[11px] font-bold text-kpi-teal">Identified</span> : <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">Guest</span>}
                {hi.high && <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-bold text-destructive"><Flame className="size-3" />High interest</span>}
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{SOURCE_LABEL[r.source as GuestSource] ?? r.source}{place(r)}{v?.stock ? ` · Stock ${v.stock}` : ""} · {nameOf(r.salesperson_id)} · {when(r.started_at)} · {engagedLabel(r.engaged_ms)} · {r.questions} {r.questions === 1 ? "question" : "questions"} · {r.vehicles_viewed} {r.vehicles_viewed === 1 ? "vehicle" : "vehicles"}</span>
              {hi.reasons.length > 0 && <span className="mt-0.5 block truncate text-xs">{hi.reasons.join(" · ")}</span>}
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </button></li>); })}</ul>}
      </section>

      <GuestSettingsPanel dealershipId={dealershipId} />
      <GuestDetail dealershipId={dealershipId} guestId={search.guest ?? null} onClose={() => go({ guest: undefined })} nameOf={nameOf} now={now} />
    </div>
  );
}

function GuestDetail({ dealershipId, guestId, onClose, nameOf, now }: { dealershipId: string; guestId: string | null; onClose: () => void; nameOf: (id: string | null) => string; now: number }) {
  const q = useQuery({ ...trafficDetailQuery(dealershipId, guestId ?? ""), enabled: !!guestId });
  const d = q.data; const s = d?.session;
  const hi = s ? interestReasons(s, d.topics) : null;
  const veh = (id: string | null) => (id ? d?.vehicles.get(id) ?? null : null);
  return <Sheet open={!!guestId} onOpenChange={(o) => { if (!o) onClose(); }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
      <SheetHeader><SheetTitle>Guest timeline</SheetTitle><SheetDescription>What this guest did on the store's QR pages. No name or contact details exist until they verify their email.</SheetDescription></SheetHeader>
      {q.isLoading ? <p role="status" className="p-4 text-sm text-muted-foreground">Loading…</p> : q.isError ? <p role="alert" className="p-4 text-sm text-destructive">{q.error.message}</p> : !s || !d || !hi ? <p className="p-4 text-sm text-muted-foreground">This guest wasn't found. They may have opted out, which erases the visit.</p> : <div className="space-y-4 p-4 pt-0">
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {([["Status", s.customer_id ? "Identified lead" : isLive(s, now) ? "Live now · guest" : "Guest"], ["Source", `${SOURCE_LABEL[s.source as GuestSource] ?? s.source}${s.source === "service_qr" ? ` · ${placementLabel((d.events.find((e) => e.kind === "open")?.detail as Record<string, unknown> | null | undefined)?.["placement"])}` : ""}`], ["Salesperson", nameOf(s.salesperson_id)], ["Visit", s.visit_number > 1 ? `Returning · visit ${s.visit_number}` : "First visit from this browser"],
            ["Started", when(s.started_at)], ["Last active", when(s.last_seen_at)], ["Time on page", engagedLabel(s.engaged_ms)], ["Questions", String(s.questions)], ["Language", s.language === "es" ? "Spanish" : "English"]] as [string, string][]).map(([k, v]) =>
            <div key={k} className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>)}
        </dl>
        <div className={cn("rounded-md border p-3 text-sm", hi.high ? "border-destructive/40 bg-destructive/5" : "border-border")}>
          <p className="font-semibold">{hi.high ? "High interest" : "Interest signals"}</p>
          {hi.reasons.length ? <ul className="mt-1 list-disc pl-5 text-muted-foreground">{hi.reasons.map((r) => <li key={r}>{r}</li>)}</ul> : <p className="mt-1 text-muted-foreground">Nothing recorded beyond opening the page.</p>}
        </div>
        {s.customer_id && <Button asChild className="min-h-11 w-full"><Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: s.customer_id }}><UserCheck className="size-4" />Open the verified lead</Link></Button>}
        <section><h3 className="font-display text-sm font-bold">Timeline</h3>
          <ol className="mt-2 space-y-2 border-l border-border pl-4">{d.events.map((e) => { const v = veh(e.vehicle_id); const topics = (e.detail as Record<string, unknown> | null)?.["topics"]; return (
            <li key={e.id} className="relative text-sm"><span aria-hidden className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-primary" />
              <p className="font-medium">{EVENT_LABEL[e.kind] ?? e.kind}{Array.isArray(topics) && topics.length ? ` about ${topics.map((x) => String(x).replace("_", " ")).join(", ")}` : ""}</p>
              <p className="text-xs text-muted-foreground">{when(e.created_at)}{v ? ` · ${v.title}${v.stock ? ` · Stock ${v.stock}` : ""}${v.vin ? ` · VIN …${v.vin.slice(-6)}` : ""}` : ""}</p>
            </li>); })}</ol>
        </section>
        {d.chats.map((c) => <details key={c.id} className="rounded-md border border-border p-3 text-sm"><summary className="cursor-pointer font-semibold"><Car className="mr-1 inline size-4" />Conversation about {c.title}</summary>
          <ul className="mt-2 space-y-2">{c.lines.map((l, i) => <li key={i} className={cn("rounded-md p-2", l.role === "customer" ? "bg-primary/10" : "border border-border bg-card")}><p className="text-[10px] font-bold uppercase text-muted-foreground">{l.role === "customer" ? "Guest" : "D.A.V.E."}</p><p className="whitespace-pre-line">{l.body}</p></li>)}</ul>
        </details>)}
      </div>}
    </SheetContent>
  </Sheet>;
}

function GuestSettingsPanel({ dealershipId }: { dealershipId: string }) {
  const qc = useQueryClient();
  const q = useQuery(guestSettingsQuery(dealershipId));
  const [draft, setDraft] = useState<GuestSettings | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) setDraft(q.data); }, [q.data]);
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!draft) return; setBusy(true);
    try { await saveGuestSettings(dealershipId, draft); toast.success("Guest settings saved. New chats use them right away."); await qc.invalidateQueries({ queryKey: ["lot-traffic", dealershipId, "settings"] }); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Settings could not be saved."); } finally { setBusy(false); }
  }
  return <section aria-labelledby="guest-settings-h" className="rounded-xl border bg-card p-4 shadow-sm">
    <h2 id="guest-settings-h" className="flex items-center gap-2 font-display text-sm font-bold"><Settings2 className="size-4" />D.A.V.E. Guest Mode settings</h2>
    {q.isError ? <p role="alert" className="mt-2 text-sm text-destructive">{q.error.message}</p> : !draft ? <p className="mt-2 text-sm text-muted-foreground">Loading…</p> : <form onSubmit={save} className="mt-3 space-y-4">
      <fieldset className="grid gap-2 sm:grid-cols-3"><legend className="mb-1 text-xs font-semibold text-muted-foreground">How guests start</legend>
        {GUEST_MODES.map((m) => <label key={m} className={cn("flex cursor-pointer gap-2 rounded-lg border p-3 text-sm", draft.mode === m ? "border-primary bg-primary/5" : "border-border")}>
          <input type="radio" name="guest-mode" className="mt-1" checked={draft.mode === m} onChange={() => setDraft({ ...draft, mode: m })} /><span><span className="block font-semibold capitalize">{m}</span><span className="text-xs text-muted-foreground">{MODE_HELP[m]}</span></span></label>)}
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-1 text-xs font-semibold text-muted-foreground">Completed D.A.V.E. replies before the save prompt (progressive)</legend>
        {GATE_SOURCES.map((s) => <label key={s} className="block text-sm font-medium">{SOURCE_LABEL[s]}<Input className="mt-1 h-10" type="number" min={1} max={30} required value={draft.limits[s]} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, [s]: Number(e.target.value) } })} /></label>)}
      </fieldset>
      <p className="text-xs text-muted-foreground">Guest chat currently runs on vehicle QR pages. Showroom, service and lanyard links keep their existing sign-up steps and are counted here; their limits are saved for when guest chat reaches them. The Hi Line website chat keeps its own required verification.</p>
      <Button type="submit" className="min-h-11" disabled={busy}>{busy ? "Saving…" : "Save guest settings"}</Button>
    </form>}
  </section>;
}
