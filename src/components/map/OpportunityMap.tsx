import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ClientOnly } from "@tanstack/react-router";
import { ArrowRight, ImageOff, MapPinOff, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { teamQuery } from "@/lib/queries";
import { customerName } from "@/lib/crm/queries";
import { signedPhotoUrls } from "@/lib/inventory/queries";
import { getAreaCentroids } from "@/lib/map/geocode.functions";
import { groupLeads, type Grouping } from "@/lib/map/areas";
import { usePrefs } from "@/lib/i18n";
import { STATUS_KEYS } from "@/lib/i18n/messages";
import type { Bubble } from "./GoogleAreaMap";
import { cn } from "@/lib/utils";

const GoogleAreaMap = lazy(() => import("./GoogleAreaMap"));
type Filter = "open" | "sold" | "due" | "overdue" | "appt" | "vehicle";
const FILTERS: [Filter, string][] = [["open", "Open leads"], ["due", "Due follow-ups"], ["overdue", "Overdue"], ["appt", "Appointments"], ["vehicle", "Vehicle interest"], ["sold", "Sold customers"]];
const TONE_LABEL: Record<Bubble["tone"], string> = { overdue: "Overdue follow-up", appt: "Upcoming appointment", lead: "Open lead", sold: "Sold customer" };
const TONE_DOT: Record<Bubble["tone"], string> = { overdue: "bg-warning", appt: "bg-kpi-teal", lead: "bg-primary", sold: "bg-success" };

export function OpportunityMap({ dealershipId, userId, canSeeAll, compact = false }: { dealershipId: string; userId: string; canSeeAll: boolean; compact?: boolean }) {
  const { t } = usePrefs();
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [filter, setFilter] = useState<Filter>("open");
  const [zoom, setZoom] = useState(6);
  const [area, setArea] = useState<string | null>(null);
  const [lead, setLead] = useState<string | null>(null);
  const [pulse, setPulse] = useState(true);
  const [showMap, setShowMap] = useState(!compact);
  const [page, setPage] = useState(0);
  useEffect(() => { try { setPulse(localStorage.getItem("diq-map-pulse") !== "off"); } catch { /* default on */ } }, []);
  const togglePulse = () => { const n = !pulse; setPulse(n); try { localStorage.setItem("diq-map-pulse", n ? "on" : "off"); } catch { /* visit only */ } };
  const all = scope === "all" && canSeeAll;
  const grouping: Grouping = zoom < 9 ? "city" : "zip";

  const data = useQuery({
    queryKey: ["opp-map", dealershipId, all ? "all" : userId],
    queryFn: async () => {
      let c = supabase.from("customers").select("id, first_name, last_name, status, assigned_to, vehicle_id, source, city, region, postal_code, country").eq("dealership_id", dealershipId).limit(2000);
      let tk = supabase.from("sales_tasks").select("customer_id, due_at").eq("dealership_id", dealershipId).eq("status", "open").not("customer_id", "is", null);
      let ap = supabase.from("appointments").select("customer_id, starts_at").eq("dealership_id", dealershipId).eq("status", "scheduled").gte("starts_at", new Date().toISOString());
      if (!all) { c = c.eq("assigned_to", userId); tk = tk.eq("assigned_to", userId); ap = ap.eq("assigned_to", userId); }
      const [cr, tr, ar] = await Promise.all([c, tk, ap]);
      for (const r of [cr, tr, ar]) if (r.error) throw r.error;
      return { customers: cr.data!, tasks: tr.data!, appts: ar.data! };
    },
  });
  const geocode = useServerFn(getAreaCentroids);
  const geo = useQuery({ queryKey: ["opp-geo", dealershipId], queryFn: () => geocode({ data: { dealershipId } }), staleTime: 10 * 60_000,
    refetchInterval: (q) => ((q.state.data?.pending ?? 0) > 0 && !q.state.data?.error ? 5000 : false) });
  const team = useQuery(teamQuery(dealershipId));
  const repName = (id: string | null) => { const p = team.data?.find((m) => m.user_id === id)?.profile; return id ? p?.full_name || p?.email || "Teammate" : "Unassigned"; };

  const now = Date.now();
  const rows = useMemo(() => {
    const d = data.data; if (!d) return [];
    const nextTask = new Map<string, string>(); for (const x of d.tasks) { const cur = nextTask.get(x.customer_id!); if (!cur || x.due_at < cur) nextTask.set(x.customer_id!, x.due_at); }
    const appt = new Set(d.appts.map((a) => a.customer_id));
    const eod = new Date(); eod.setHours(23, 59, 59, 999);
    return d.customers.map((c) => {
      const due = nextTask.get(c.id) ?? null;
      const overdue = !!due && new Date(due).getTime() < now;
      const tone: Bubble["tone"] = c.status === "sold" ? "sold" : overdue ? "overdue" : appt.has(c.id) ? "appt" : "lead";
      return { ...c, due, overdue, dueToday: !!due && new Date(due) <= eod, hasAppt: appt.has(c.id), tone };
    }).filter((c) => filter === "sold" ? c.status === "sold" : c.status !== "sold" && c.status !== "lost" && (
      filter === "open" || (filter === "due" && c.dueToday) || (filter === "overdue" && c.overdue) || (filter === "appt" && c.hasAppt) || (filter === "vehicle" && !!c.vehicle_id)));
  }, [data.data, filter, now]);

  const { groups, unmapped } = useMemo(() => groupLeads(rows, geo.data?.centroids ?? {}, grouping), [rows, geo.data, grouping]);
  const rank = { overdue: 3, appt: 2, lead: 1, sold: 0 } as const;
  const bubbles: Bubble[] = groups.map((g) => {
    const tone = g.items.reduce<Bubble["tone"]>((a, i) => (rank[i.tone] > rank[a] ? i.tone : a), g.items[0]!.tone);
    return { key: g.key, lat: g.lat, lng: g.lng, label: g.label, count: g.items.length, tone, pulse: pulse && g.items.some((i) => i.overdue) };
  });
  const sel = groups.find((g) => g.key === area) ?? null;
  const PAGE = compact ? 5 : 12;
  const list = sel ? sel.items : [];
  const selLead = rows.find((r) => r.id === lead) ?? null;
  const statusT = (s: string) => (STATUS_KEYS[s] ? t(STATUS_KEYS[s]!) : s.replace(/_/g, " "));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Whose leads" className="flex rounded-full bg-muted p-0.5 text-xs font-semibold">
          <button type="button" aria-pressed={!all} onClick={() => { setScope("mine"); setArea(null); }} className={cn("min-h-9 rounded-full px-3", !all ? "bg-card shadow-sm" : "text-muted-foreground")}>My leads</button>
          {canSeeAll && <button type="button" aria-pressed={all} onClick={() => { setScope("all"); setArea(null); }} className={cn("min-h-9 rounded-full px-3", all ? "bg-card shadow-sm" : "text-muted-foreground")}>All authorized leads</button>}
        </div>
        <div role="group" aria-label="Filter map" className="flex flex-wrap gap-1">
          {FILTERS.map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setArea(null); setPage(0); }} className={cn("min-h-9 rounded-full px-3 text-xs font-semibold", filter === k ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground")}>{l}</button>)}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <Kpi label="Mapped leads" value={rows.length - unmapped.length} />
        <Kpi label={grouping === "city" ? "Cities" : "ZIP areas"} value={groups.length} />
        <Kpi label="Top area" value={groups[0] ? `${groups[0].label} · ${groups[0].items.length}` : "—"} />
        <Kpi label="Unmapped leads" value={unmapped.length} hint="No city or ZIP given" />
      </dl>

      {showMap ? (
        <div className="relative">
          <ClientOnly fallback={<div className={cn("rounded-xl bg-muted", compact ? "h-64" : "h-[60vh] min-h-80")} />}>
            <Suspense fallback={<div className={cn("rounded-xl bg-muted", compact ? "h-64" : "h-[60vh] min-h-80")} />}>
              <GoogleAreaMap bubbles={bubbles} selected={area} onSelect={(k) => { setArea(k); setLead(null); setPage(0); }} onZoom={setZoom} className={compact ? "h-64" : "h-[60vh] min-h-80"} />
            </Suspense>
          </ClientOnly>
          <div className="pointer-events-none absolute bottom-2 start-2 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-card/90 px-3 py-2 text-[11px] shadow-sm backdrop-blur-sm" aria-label="Legend">
            {(Object.keys(TONE_LABEL) as Bubble["tone"][]).map((k) => <span key={k} className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-full", TONE_DOT[k])} aria-hidden />{TONE_LABEL[k]}</span>)}
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setShowMap(true)} className="flex min-h-11 w-full items-center justify-center rounded-xl border border-dashed text-sm font-semibold text-primary hover:bg-muted">Show map preview</button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>Areas come only from the city or ZIP a customer gave you. Grouped by {grouping === "city" ? "city — zoom in for ZIP areas" : "ZIP"}. No live location or street addresses.</p>
        <label className="flex min-h-9 items-center gap-2"><input type="checkbox" checked={pulse} onChange={togglePulse} className="size-4 accent-[var(--primary)]" />Soft ring on overdue areas</label>
      </div>
      {geo.data && !geo.data.configured && <p role="status" className="rounded-lg bg-warning/15 px-3 py-2 text-sm">Area lookup isn't configured yet, so {geo.data.pending} area(s) can't be placed.</p>}
      {geo.data?.error && <p role="status" className="rounded-lg bg-warning/15 px-3 py-2 text-sm">Some areas couldn't be looked up right now. They show as unmapped until the next try.</p>}
      {!!geo.data?.pending && geo.data.configured && !geo.data.error && <p role="status" className="text-xs text-muted-foreground">Looking up {geo.data.pending} more area(s)…</p>}

      <section aria-label="Areas list" className="rounded-xl border bg-card">
        <h3 className="border-b px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Leads by area</h3>
        <ul className="divide-y">
          {groups.slice(0, compact ? 4 : 50).map((g) => (
            <li key={g.key}><button type="button" aria-expanded={area === g.key} onClick={() => { setArea(area === g.key ? null : g.key); setLead(null); setPage(0); }} className={cn("flex min-h-11 w-full items-center justify-between gap-3 px-4 text-start text-sm hover:bg-muted/50", area === g.key && "bg-muted/60")}>
              <span className="flex items-center gap-2"><span className={cn("size-2.5 rounded-full", TONE_DOT[bubbles.find((b) => b.key === g.key)!.tone])} aria-hidden />{g.label}</span>
              <span className="text-xs text-muted-foreground">{g.items.length} lead{g.items.length === 1 ? "" : "s"}{g.items.some((i) => i.overdue) ? " · overdue" : ""}</span>
            </button></li>
          ))}
          {!groups.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">{data.isLoading || geo.isLoading ? t("common.loading") : "No mapped leads for this filter yet. Add a city or ZIP when a customer shares it."}</li>}
          {!!unmapped.length && <li className="flex min-h-11 items-center gap-2 px-4 text-sm text-muted-foreground"><MapPinOff className="size-4" />{unmapped.length} unmapped lead{unmapped.length === 1 ? "" : "s"} (no city or ZIP on file)</li>}
        </ul>
      </section>

      {sel && (
        <section aria-label={`Leads in ${sel.label}`} className="rounded-xl border bg-card p-4">
          <div className="mb-2 flex items-center justify-between"><h3 className="font-display font-bold">{sel.label}</h3><button type="button" aria-label="Close area" onClick={() => setArea(null)} className="grid size-9 place-items-center rounded-md hover:bg-muted"><X className="size-4" /></button></div>
          <ul className="divide-y text-sm">
            {list.slice(page * PAGE, page * PAGE + PAGE).map((l) => (
              <li key={l.id}><button type="button" onClick={() => setLead(l.id)} aria-pressed={lead === l.id} className="flex min-h-11 w-full items-center justify-between gap-2 text-start hover:text-primary">
                <span translate="no">{customerName(l)}</span><span className="text-xs capitalize text-muted-foreground">{statusT(l.status)}{l.overdue ? " · overdue" : ""}</span></button></li>
            ))}
          </ul>
          {list.length > PAGE && <div className="mt-2 flex items-center justify-between text-xs"><button type="button" disabled={!page} onClick={() => setPage(page - 1)} className="min-h-9 px-2 disabled:opacity-40">Previous</button><span>{page + 1} / {Math.ceil(list.length / PAGE)}</span><button type="button" disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage(page + 1)} className="min-h-9 px-2 disabled:opacity-40">Next</button></div>}
          {selLead && <LeadSummary dealershipId={dealershipId} lead={selLead} rep={repName(selLead.assigned_to)} statusLabel={statusT(selLead.status)} />}
        </section>
      )}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return <div className="rounded-xl border bg-card px-3 py-2"><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" title={hint}>{label}</dt><dd className="truncate font-display text-lg font-bold">{value}</dd></div>;
}

function LeadSummary({ dealershipId, lead, rep, statusLabel }: { dealershipId: string; lead: { id: string; first_name: string; last_name: string | null; vehicle_id: string | null; due: string | null; overdue: boolean; city: string | null; postal_code: string | null }; rep: string; statusLabel: string }) {
  const v = useQuery({
    queryKey: ["map-lead-vehicle", lead.vehicle_id], enabled: !!lead.vehicle_id,
    queryFn: async () => {
      const [veh, ph] = await Promise.all([
        supabase.from("vehicles").select("year, make, model, trim, stock_number").eq("id", lead.vehicle_id!).maybeSingle(),
        supabase.from("vehicle_photos").select("storage_path, caption").eq("vehicle_id", lead.vehicle_id!).order("approved", { ascending: false }).order("position").limit(1),
      ]);
      const p = ph.data?.[0]; const urls = p ? await signedPhotoUrls([p.storage_path]) : {};
      return { veh: veh.data, url: p ? urls[p.storage_path] ?? null : null, synthetic: !!p?.caption?.startsWith("SYNTHETIC SAMPLE") };
    },
  });
  const veh = v.data?.veh;
  return (
    <div className="mt-3 grid gap-3 rounded-xl border bg-muted/30 p-3 sm:grid-cols-[160px_1fr]">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
        {v.data?.url ? <img src={v.data.url} alt={veh ? `${veh.year ?? ""} ${veh.make ?? ""} ${veh.model ?? ""}` : "Vehicle"} className="size-full object-cover" />
          : <div className="grid size-full place-items-center p-2 text-center text-xs text-muted-foreground"><span><ImageOff className="mx-auto mb-1 size-5" />{lead.vehicle_id ? "No vehicle photo yet" : "No vehicle selected"}</span></div>}
        {v.data?.synthetic && <span className="absolute bottom-1 start-1 rounded bg-card/90 px-1.5 text-[10px]">Synthetic sample</span>}
      </div>
      <div className="min-w-0 text-sm">
        <p className="font-display text-base font-bold" translate="no">{customerName(lead)}</p>
        <p className="text-muted-foreground">{[lead.city, lead.postal_code].filter(Boolean).join(" ")}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Status</dt><dd className="capitalize">{statusLabel}</dd>
          <dt className="text-muted-foreground">Salesperson</dt><dd className="truncate">{rep}</dd>
          <dt className="text-muted-foreground">Next follow-up</dt><dd className={cn(lead.overdue && "font-semibold text-warning-foreground dark:text-warning")}>{lead.due ? `${new Date(lead.due).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}${lead.overdue ? " (overdue)" : ""}` : "None scheduled"}</dd>
          <dt className="text-muted-foreground">Vehicle</dt><dd className="truncate">{veh ? [veh.year, veh.make, veh.model, veh.trim].filter(Boolean).join(" ") : "—"}</dd>
        </dl>
        <Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: lead.id }} className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-primary">Open lead <ArrowRight className="size-4 rtl:rotate-180" /></Link>
      </div>
    </div>
  );
}
