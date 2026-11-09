import { useT } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType } from "react";
import { ArrowRight, Users, BarChart3, LayoutGrid, Zap, ChevronRight, MessageSquare, CalendarClock, CalendarDays, UserPlus, Car, Calculator, IdCard } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { useWorkspace } from "@/lib/use-workspace";
import { RecentActivity } from "@/components/activity/RecentActivity";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { customerName } from "@/lib/crm/queries";
import { CustomerActivity } from "@/components/home/CustomerActivity";
import { VehicleSpotlight } from "@/components/home/VehicleSpotlight";
import { FloatingCarHero } from "@/components/home/FloatingCarHero";
import { calmPick, type CalmItem } from "@/lib/crm/calm-home";
import { cn } from "@/lib/utils";
import { OpportunityMap } from "@/components/map/OpportunityMap";
import { isManager } from "@/lib/modules";
import { Map as MapIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My Day — DealerIQ Salesperson", "Your next action, customer activity and the vehicle your customer is interested in."),
  component: Home,
});

function useNow() { const [n, setN] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), 60000); return () => clearInterval(t); }, []); return n; }

function Home() {
  const { dealershipId } = Route.useParams();
  const { user, dealership, roles } = useWorkspace(dealershipId);
  const me = user.id; const now = useNow();
  const q = useQuery({
    queryKey: ["calm-home", dealershipId, me], refetchInterval: 60000,
    queryFn: async () => {
      const [queue, convs, reads, tasks, appts, leads, deals, prof] = await Promise.all([
        supabase.rpc("handoff_queue", { _dealership_id: dealershipId }),
        supabase.from("conversations").select("id, last_message_at, customer_id").eq("dealership_id", dealershipId).eq("assigned_to", me).neq("status", "closed"),
        supabase.from("conversation_reads").select("conversation_id, last_read_at").eq("user_id", me),
        supabase.from("sales_tasks").select("id, due_at").eq("dealership_id", dealershipId).eq("assigned_to", me).eq("status", "open"),
        supabase.from("appointments").select("id, starts_at").eq("dealership_id", dealershipId).eq("assigned_to", me).eq("status", "scheduled").gte("starts_at", new Date().toISOString()),
        supabase.from("customers").select("id, first_name, last_name, status, vehicle_id, source, created_at").eq("dealership_id", dealershipId).eq("assigned_to", me).not("status", "in", "(sold,lost)").order("created_at", { ascending: false }).limit(50),
        supabase.from("deals").select("status, updated_at").eq("dealership_id", dealershipId).eq("created_by", me),
        supabase.from("profiles").select("full_name").eq("id", me).maybeSingle(),
      ]);
      for (const r of [queue, convs, reads, tasks, appts, leads, deals]) if (r.error) throw r.error;
      return { queue: queue.data!, convs: convs.data!, reads: reads.data!, tasks: tasks.data!, appts: appts.data!, leads: leads.data!, deals: deals.data!, name: (prof.data?.full_name ?? "").split(" ")[0] };
    },
  });
  const d = q.data;
  const readMap = new Map((d?.reads ?? []).map((r) => [r.conversation_id, r.last_read_at]));
  const unread = (d?.convs ?? []).filter((c) => { const r = readMap.get(c.id); return !r || new Date(c.last_message_at) > new Date(r); }).length;
  const eod = new Date(now); eod.setHours(23, 59, 59, 999);
  const due = (d?.tasks ?? []).filter((t) => new Date(t.due_at) <= eod);
  const overdueTasks = due.filter((t) => new Date(t.due_at).getTime() < now).length;
  const waiting = (d?.queue ?? []).filter((h) => h.status === "requested");
  const item = calmPick({
    overdueHandoffs: waiting.filter((h) => h.sla_due_at && new Date(h.sla_due_at).getTime() < now).length,
    waitingHandoffs: waiting.length,
    toAcknowledge: (d?.queue ?? []).filter((h) => h.status === "claimed" && h.claimed_by === me && !h.ack_at).length,
    overdueTasks, apptsNext2h: (d?.appts ?? []).filter((a) => new Date(a.starts_at).getTime() <= now + 2 * 3600_000).length,
    unread, dueTodayTasks: due.length - overdueTasks,
  });
  const sold30 = (d?.deals ?? []).filter((x) => x.status === "sold" && new Date(x.updated_at).getTime() > now - 30 * 864e5).length;
  const topConv = waiting[0]?.conversation_id ?? null;
  const spotCustomer = (d?.convs ?? []).find((c) => c.id === topConv)?.customer_id ?? null;
  const hour = new Date(now).getHours();
  const t = useT();
  const greet = hour < 12 ? t("home.morning") : hour < 17 ? t("home.afternoon") : t("home.evening");

  return (
    <div className="dashboard-home mx-auto max-w-[1400px] space-y-4 pb-24">
      <FloatingCarHero><header className="flex flex-col gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">DealerIQ 2.0 · {dealership?.name ?? "Salesperson"}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold">{greet}{d?.name ? `, ${d.name}` : ""}!</h1>
          <p className="text-xs text-muted-foreground">Here&apos;s what&apos;s happening with your customers today.</p>
        </div>
        <p className="text-sm text-muted-foreground">{new Date(now).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
      </header></FloatingCarHero>

      {q.isLoading ? <p role="status" className="text-muted-foreground">Loading…</p> : q.error ? <p className="text-destructive">Couldn't load your day.</p> : (<>
        <section className="dashboard-glass-metrics grid grid-cols-3 gap-3 lg:grid-cols-5">
          <div className="col-span-3 lg:col-span-2"><NextAction item={item} dealershipId={dealershipId} /></div>
          <Kpi label="Messages to reply" value={unread} icon={MessageSquare} bar="bg-kpi-blue" chip="bg-kpi-blue/12 text-kpi-blue" to="/d/$dealershipId/conversations" dealershipId={dealershipId} />
          <Kpi label="Follow-ups due" value={due.length} icon={CalendarClock} bar="bg-kpi-amber" chip="bg-kpi-amber/20 text-kpi-amber" to="/c/$dealershipId/workspace" dealershipId={dealershipId} />
          <Kpi label="Upcoming appts" value={d!.appts.length} icon={CalendarDays} bar="bg-kpi-purple" chip="bg-kpi-purple/12 text-kpi-purple" to="/c/$dealershipId/workspace" dealershipId={dealershipId} />
        </section>

        <PanelPrefsProvider userId={me}>
          <section className="grid gap-4 lg:grid-cols-[1fr_360px] lg:items-start">
            <VehicleSpotlight dealershipId={dealershipId} leads={d!.leads} preferredCustomerId={spotCustomer} />
            <div className="space-y-4">
              <CustomerActivity dealershipId={dealershipId} me={me} queue={d!.queue} now={now} />
              <section aria-labelledby="quick-h" className="rounded-xl border bg-card p-4 shadow-sm">
                <h2 id="quick-h" className="mb-3 text-sm font-bold">{t("home.quickActions")}</h2>
                <div className="grid grid-cols-2 gap-2">
                  <Tile to="/d/$dealershipId/leads" label="Add lead" hint="New customer" icon={UserPlus} tone="bg-kpi-blue/12 text-kpi-blue" dealershipId={dealershipId} />
                  <Tile to="/c/$dealershipId/inventory" label="Inventory" hint="Find a vehicle" icon={Car} tone="bg-kpi-teal/15 text-kpi-teal" dealershipId={dealershipId} />
                  <Tile to="/d/$dealershipId/deals" label="Deal desk" hint="Work a deal" icon={Calculator} tone="bg-kpi-green/15 text-kpi-green" dealershipId={dealershipId} />
                  <Tile to="/c/$dealershipId/profile" label="My card" hint="Share your card" icon={IdCard} tone="bg-kpi-purple/12 text-kpi-purple" dealershipId={dealershipId} />
                </div>
              </section>
            </div>
          </section>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <CollapsiblePanel id="home2-leads" title={t("home.myLeads")} icon={<Users className="size-4" />} tone="blue" defaultOpen={false} summary={`${d!.leads.length} open`}>
              <ul className="divide-y text-sm">
                {d!.leads.slice(0, 5).map((c) => <li key={c.id} className="flex min-h-11 items-center justify-between"><span>{customerName(c)}</span><span className="text-xs capitalize text-muted-foreground">{c.status.replace(/_/g, " ")}</span></li>)}
                {!d!.leads.length && <li className="py-2 text-muted-foreground">No open leads.</li>}
              </ul>
              <Link to="/d/$dealershipId/leads" params={{ dealershipId }} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">All leads <ArrowRight className="size-4" /></Link>
            </CollapsiblePanel>
            <CollapsiblePanel id="home2-numbers" title={t("home.myNumbers")} icon={<BarChart3 className="size-4" />} tone="green" defaultOpen={false} summary={`${sold30} sold in the last 30 days`}>
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-muted-foreground">Sold (30 days)</dt><dd className="text-2xl font-semibold">{sold30}</dd></div>
                <div><dt className="text-muted-foreground">Working deals</dt><dd className="text-2xl font-semibold">{d!.deals.filter((x) => !["sold", "lost"].includes(x.status)).length}</dd></div>
                <div><dt className="text-muted-foreground">Open leads</dt><dd className="text-2xl font-semibold">{d!.leads.length}</dd></div>
              </dl>
            </CollapsiblePanel>
            <div className="md:col-span-2">
              <CollapsiblePanel id="home2-map" title="Customer Opportunity Map" icon={<MapIcon className="size-4" />} tone="teal" defaultOpen={false} summary="Your leads by city and ZIP"
                action={<Link to="/c/$dealershipId/map" params={{ dealershipId }} className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-primary">Full map <ArrowRight className="size-4 rtl:rotate-180" /></Link>}>
                <OpportunityMap dealershipId={dealershipId} userId={me} canSeeAll={isManager(roles)} compact />
              </CollapsiblePanel>
            </div>
            <RecentActivity dealershipId={dealershipId} userId={me} mine panelId="home2-activity" limit={3} />
            <CollapsiblePanel id="home2-tools" title={t("home.moreTools")} icon={<LayoutGrid className="size-4" />} tone="violet" defaultOpen={false} summary="Workspace, AI, marketing, training">
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {([["/c/$dealershipId/workspace", "Full workspace (tasks, deals, AI)"], ["/c/$dealershipId/handoffs", "Handoff details"], ["/c/$dealershipId/notifications", "All customer activity"],
                  ["/c/$dealershipId/marketing", "AI Marketing Studio"], ["/d/$dealershipId/activity", "Activity history"]] as const).map(([to, l]) => (
                  <li key={to}><Link to={to} params={{ dealershipId }} className="flex min-h-11 items-center rounded-md px-2 hover:bg-muted">{l}</Link></li>))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">Training (DealerIQ Academy) is in the Full workspace.</p>
            </CollapsiblePanel>
          </div>
        </PanelPrefsProvider>
      </>)}
    </div>
  );
}

function NextAction({ item, dealershipId }: { item: CalmItem; dealershipId: string }) {
  const urgent = item.tone === "urgent";
  const body = <><div className="min-w-0"><p className="text-xl font-extrabold">{item.title}</p><p className="text-sm text-muted-foreground">{item.detail}</p></div><ChevronRight className={cn("size-6 shrink-0", urgent ? "text-destructive" : "text-primary")} /></>;
  return (
    <section aria-labelledby="next-action" className={cn("h-full rounded-xl border-2 bg-card p-4 shadow-sm", urgent ? "border-destructive/60" : "border-primary")}>
      <h2 id="next-action" className={cn("flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest", urgent ? "text-destructive" : "text-primary")}><Zap className="size-3.5" />{urgent ? "Needs you now" : item.tone === "done" ? "All clear" : "Your next action"}</h2>
      {item.cta ? <Link to={item.cta.to} params={{ dealershipId }} className="mt-2 flex min-h-11 items-center justify-between gap-3">{body}</Link> : <div className="mt-2 flex items-center justify-between gap-3">{body}</div>}
    </section>
  );
}

type TileTo = "/d/$dealershipId/leads" | "/c/$dealershipId/inventory" | "/d/$dealershipId/deals" | "/c/$dealershipId/profile";
function Tile({ to, label, hint, icon: Icon, tone, dealershipId }: { to: TileTo; label: string; hint: string; icon: ComponentType<{ className?: string }>; tone: string; dealershipId: string }) {
  return (
    <Link to={to} params={{ dealershipId }} className="flex min-h-14 items-center gap-2 rounded-lg border bg-muted/20 p-2 transition hover:bg-card hover:shadow-sm motion-reduce:transition-none">
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", tone)}><Icon className="size-4" /></span>
      <span className="min-w-0"><span className="block truncate text-sm font-bold">{label}</span><span className="block truncate text-[11px] text-muted-foreground">{hint}</span></span>
    </Link>
  );
}

function Kpi({ label, value, icon: Icon, bar, chip, to, dealershipId }: { label: string; value: number; icon: ComponentType<{ className?: string }>; bar: string; chip: string; to: "/d/$dealershipId/conversations" | "/c/$dealershipId/workspace"; dealershipId: string }) {
  return (
    <Link to={to} params={{ dealershipId }} className="group relative flex h-full flex-col items-start gap-2 overflow-hidden rounded-xl border bg-card p-3 pt-4 shadow-sm sm:flex-row sm:items-center sm:gap-3 sm:p-4 sm:pt-5 transition hover:-translate-y-0.5 hover:shadow-lift motion-reduce:transition-none">
      <span className={cn("absolute inset-x-0 top-0 h-1", bar)} aria-hidden />
      <span className={cn("hidden size-11 shrink-0 place-items-center rounded-xl sm:grid", chip)}><Icon className="size-5" /></span>
      <div className="min-w-0 flex-1"><dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="text-xl font-extrabold">{value}</dd></div>
      <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}
