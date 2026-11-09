import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRight, Users, BarChart3, LayoutGrid } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { useWorkspace } from "@/lib/use-workspace";
import { Button } from "@/components/ui/button";
import { RecentActivity } from "@/components/activity/RecentActivity";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { customerName } from "@/lib/crm/queries";
import { CustomerActivity } from "@/components/home/CustomerActivity";
import { VehicleSpotlight } from "@/components/home/VehicleSpotlight";
import { calmPick, type CalmItem } from "@/lib/crm/calm-home";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My Day — DealerIQ Salesperson", "Your one next step, plus messages, follow-ups and appointments at a glance."),
  component: Home,
});

function useNow() { const [n, setN] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), 60000); return () => clearInterval(t); }, []); return n; }

function Home() {
  const { dealershipId } = Route.useParams();
  const { user, dealership } = useWorkspace(dealershipId);
  const me = user.id; const now = useNow();
  const q = useQuery({
    queryKey: ["calm-home", dealershipId, me], refetchInterval: 60000,
    queryFn: async () => {
      const [queue, convs, reads, tasks, appts, leads, deals] = await Promise.all([
        supabase.rpc("handoff_queue", { _dealership_id: dealershipId }),
        supabase.from("conversations").select("id, last_message_at, customer_id").eq("dealership_id", dealershipId).eq("assigned_to", me).neq("status", "closed"),
        supabase.from("conversation_reads").select("conversation_id, last_read_at").eq("user_id", me),
        supabase.from("sales_tasks").select("id, due_at").eq("dealership_id", dealershipId).eq("assigned_to", me).eq("status", "open"),
        supabase.from("appointments").select("id, starts_at").eq("dealership_id", dealershipId).eq("assigned_to", me).eq("status", "scheduled").gte("starts_at", new Date().toISOString()),
        supabase.from("customers").select("id, first_name, last_name, status, vehicle_id, source, created_at").eq("dealership_id", dealershipId).eq("assigned_to", me).not("status", "in", "(sold,lost)").order("created_at", { ascending: false }).limit(50),
        supabase.from("deals").select("status, updated_at").eq("dealership_id", dealershipId).eq("created_by", me),
      ]);
      for (const r of [queue, convs, reads, tasks, appts, leads, deals]) if (r.error) throw r.error;
      return { queue: queue.data!, convs: convs.data!, reads: reads.data!, tasks: tasks.data!, appts: appts.data!, leads: leads.data!, deals: deals.data! };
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
  // Spotlight starts on the customer behind the top handoff, if they are mine; otherwise first lead with a vehicle.
  const topConv = waiting[0]?.conversation_id ?? null;
  const spotCustomer = (d?.convs ?? []).find((c) => c.id === topConv)?.customer_id ?? null;
  const hour = new Date(now).getHours();

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <header className="flex items-start justify-between gap-4 pt-2">
        <div>
          <p className="text-sm text-muted-foreground">{new Date(now).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight">{hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}</h1>
        </div>
      </header>

      {q.isLoading ? <p role="status" className="mt-10 text-muted-foreground">Loading…</p> : q.error ? <p className="mt-10 text-destructive">Couldn't load your day.</p> : (<>
        <NextUp item={item} dealershipId={dealershipId} />
        <dl className="mt-6 grid grid-cols-3 gap-3">
          <Metric label="Messages to reply" value={unread} to="/d/$dealershipId/conversations" dealershipId={dealershipId} />
          <Metric label="Follow-ups due" value={due.length} to="/c/$dealershipId/workspace" dealershipId={dealershipId} />
          <Metric label="Upcoming appts" value={d!.appts.length} to="/c/$dealershipId/workspace" dealershipId={dealershipId} />
        </dl>

        <VehicleSpotlight dealershipId={dealershipId} leads={d!.leads} preferredCustomerId={spotCustomer} />
        <PanelPrefsProvider userId={me}>
          <div className="mt-8 space-y-3">
            <CustomerActivity dealershipId={dealershipId} me={me} queue={d!.queue} now={now} />
            <CollapsiblePanel id="home2-leads" title="My Leads" icon={<Users className="size-4" />} tone="blue" defaultOpen={false} summary={`${d!.leads.length} open`}>
              <ul className="divide-y text-sm">
                {d!.leads.slice(0, 5).map((c) => <li key={c.id} className="flex min-h-11 items-center justify-between"><span>{customerName(c)}</span><span className="text-xs capitalize text-muted-foreground">{c.status.replace(/_/g, " ")}</span></li>)}
                {!d!.leads.length && <li className="py-2 text-muted-foreground">No open leads.</li>}
              </ul>
              <Link to="/d/$dealershipId/leads" params={{ dealershipId }} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">All leads <ArrowRight className="size-4" /></Link>
            </CollapsiblePanel>
            <CollapsiblePanel id="home2-numbers" title="My Numbers" icon={<BarChart3 className="size-4" />} tone="blue" defaultOpen={false} summary={`${sold30} sold in the last 30 days`}>
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-muted-foreground">Sold (30 days)</dt><dd className="text-2xl font-semibold">{sold30}</dd></div>
                <div><dt className="text-muted-foreground">Working deals</dt><dd className="text-2xl font-semibold">{d!.deals.filter((x) => !["sold", "lost"].includes(x.status)).length}</dd></div>
                <div><dt className="text-muted-foreground">Open leads</dt><dd className="text-2xl font-semibold">{d!.leads.length}</dd></div>
              </dl>
            </CollapsiblePanel>
            <RecentActivity dealershipId={dealershipId} userId={me} mine panelId="home2-activity" limit={3} />
            <CollapsiblePanel id="home2-tools" title="More Tools" icon={<LayoutGrid className="size-4" />} tone="blue" defaultOpen={false} summary="Workspace, AI, marketing, training, card">
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {([["/c/$dealershipId/workspace", "Full workspace (spotlight, tasks, deals, AI)"], ["/c/$dealershipId/handoffs", "Handoff details"], ["/c/$dealershipId/notifications", "All customer activity"],
                  ["/c/$dealershipId/marketing", "AI Marketing Studio"], ["/c/$dealershipId/inventory", "Inventory"], ["/c/$dealershipId/profile", "My card & profile"], ["/d/$dealershipId/deals", "Deal desk"], ["/d/$dealershipId/activity", "Activity history"]] as const).map(([to, l]) => (
                  <li key={to}><Link to={to} params={{ dealershipId }} className="flex min-h-11 items-center rounded-md px-2 hover:bg-muted">{l}</Link></li>))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">Training (DealerIQ Academy) is in the Full workspace. {dealership?.name}</p>
            </CollapsiblePanel>
          </div>
        </PanelPrefsProvider>
      </>)}
    </div>
  );
}

const TONE: Record<CalmItem["tone"], string> = { urgent: "border-destructive/40", normal: "border-border", done: "border-border" };
function NextUp({ item, dealershipId }: { item: CalmItem; dealershipId: string }) {
  return (
    <section aria-labelledby="next-up" className={`mt-8 rounded-2xl border bg-card p-6 shadow-card ${TONE[item.tone]}`}>
      <h2 id="next-up" className={`text-xs font-semibold uppercase tracking-widest ${item.tone === "urgent" ? "text-destructive" : "text-muted-foreground"}`}>{item.tone === "urgent" ? "Needs you now" : item.tone === "done" ? "All clear" : "Next up"}</h2>
      <p className="mt-2 font-display text-2xl font-bold">{item.title}</p>
      <p className="mt-1 text-muted-foreground">{item.detail}</p>
      {item.cta && <Button asChild className="mt-5 min-h-11" variant={item.tone === "urgent" ? "destructive" : "default"}><Link to={item.cta.to} params={{ dealershipId }}>{item.cta.label} <ArrowRight className="size-4" /></Link></Button>}
    </section>
  );
}
function Metric({ label, value, to, dealershipId }: { label: string; value: number; to: "/d/$dealershipId/conversations" | "/c/$dealershipId/workspace"; dealershipId: string }) {
  return (
    <Link to={to} params={{ dealershipId }} className="rounded-xl bg-muted/50 p-4 hover:bg-muted">
      <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd>
    </Link>
  );
}
