import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { teamQuery } from "@/lib/queries";
import { useSpotlightPreview } from "@/components/home/useSpotlightPreview";
import { VehicleSpotlight } from "@/components/home/VehicleSpotlight";
import { DashboardAssistant } from "@/components/assistant/DashboardAssistant";
import { CustomerActivity } from "@/components/home/CustomerActivity";
import { ArrangeableDashboard } from "@/components/home/ArrangeableDashboard";
import { useT, usePrefs } from "@/lib/i18n";
import { SalesTower } from "@/components/tower/SalesTower";
import { RecentActivity } from "@/components/activity/RecentActivity";
import { useViewpoint } from "@/lib/use-viewpoint";
import { VIEWPOINT_LABEL } from "@/lib/workspace-viewpoint";
import type { ViewAs } from "@/lib/tower/view-as";
import { isManager } from "@/lib/modules";
import { supabase } from "@/integrations/supabase/client";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { FollowUpCommandCenter } from "@/components/followup/FollowUpCommandCenter";
import { MeetingControls } from '@/components/team/MeetingControls';
import { GamePlan } from '@/components/team/GamePlan';

export const Route = createFileRoute("/_authenticated/d/$dealershipId/")({
  head: () => pageMeta("Inventory dashboard — DealerIQ Sales Hub", "Dealership inventory and print portal overview."),
  component: Dashboard,
});

function Dashboard() {
  const { previewConv, setPreviewConv, preview } = useSpotlightPreview();
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user, viewpoint, viewpoints, selectViewpoint } = useViewpoint(dealershipId);
  const towerView: ViewAs | undefined = viewpoint === "owner" || viewpoint === "manager" || viewpoint === "salesperson" ? viewpoint : undefined;
  const team = useQuery(teamQuery(dealershipId));
  const t = useT();
  const context = useQuery({ queryKey: ["dealer-home-context", dealershipId], refetchInterval: 60000, queryFn: async () => {
    const [leads, queue, conversations] = await Promise.all([
      supabase.from("customers").select("id, first_name, last_name, status, vehicle_id, source, created_at").eq("dealership_id", dealershipId).not("status", "in", "(sold,lost)").order("created_at", { ascending: false }).limit(50),
      supabase.rpc("handoff_queue", { _dealership_id: dealershipId }),
      supabase.from("conversations").select("id, customer_id").eq("dealership_id", dealershipId).neq("status", "closed").limit(500),
    ]);
    if (leads.error) throw leads.error; if (queue.error) throw queue.error; if (conversations.error) throw conversations.error;
    return { leads: leads.data, queue: queue.data, conversations: conversations.data };
  }});
  const waiting = context.data?.queue.filter((h) => h.status === "requested") ?? [];

  const counts = useQuery({ queryKey: ["overview-counts", dealershipId], queryFn: async () => {
    const [vehicles, leads] = await Promise.all([supabase.from("vehicles").select("id", { count: "exact", head: true }).eq("dealership_id", dealershipId), supabase.from("customers").select("id", { count: "exact", head: true }).eq("dealership_id", dealershipId).not("status", "in", "(sold,lost)")]);
    if (vehicles.error) throw vehicles.error; if (leads.error) throw leads.error; return { vehicles: vehicles.count, leads: leads.count };
  }});
  const stats = [
    { label: "Active team members", value: team.data?.filter((m) => m.active).length },
    { label: "Vehicles", value: counts.data?.vehicles },
    { label: "Open leads", value: counts.data?.leads },
  ];

  const { prefs } = usePrefs();
  const style = prefs.dashboardTheme ?? "modern";
  // The modern dashboard is a management page; in Salesperson view the person's work starts at Leads, as before.
  if (style !== "tower" && viewpoint === "salesperson") return <Navigate to="/c/$dealershipId/leads" params={{ dealershipId }} replace />;
  return (
    <DashboardAssistant dealershipId={dealershipId} roles={roles}>
    {style === "tower" ? (
<div className="pb-24">
      <SalesTower dealershipId={dealershipId} dealershipName={dealership?.name ?? "Dealership"} roles={roles} me={user.id} scope="d" {...(towerView ? { viewAs: towerView, onViewAs: (v: ViewAs) => { selectViewpoint(v, `/d/${dealershipId}`); } } : {})} />
    </div>
    ) : (
    <div className="dashboard-home editorial-home mx-auto max-w-[1400px] space-y-6">
      <header className="pt-3">
        <div className="flex flex-wrap justify-end gap-2">
          <div role="radiogroup" aria-label="View as" className="dash-style-toggle">
            {viewpoints.map((v) => <button key={v} type="button" role="radio" aria-checked={v === viewpoint} onClick={() => { if (v !== viewpoint) selectViewpoint(v); }}>{VIEWPOINT_LABEL[v]}</button>)}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">DealerIQ 2.0 · {dealership?.name}</p>
        <h1 className="mt-2 text-3xl font-semibold">{t("nav.dashboard")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("home.welcome")}</p>
      </header>
      {context.error && <p role="alert" className="text-destructive">Couldn't load customer activity. Refresh to try again.</p>}
      <PanelPrefsProvider userId={user.id}>
        <ArrangeableDashboard userId={user.id} scope="d"
          labels={{ "kpi-messages": stats[0]!.label, "kpi-followups": stats[1]!.label, "kpi-appts": stats[2]!.label }}
          blocks={{
            "kpi-messages": <Stat {...stats[0]!} />, "kpi-followups": <Stat {...stats[1]!} />, "kpi-appts": <Stat {...stats[2]!} />,
            next: (
              <section className="border-s-2 border-primary px-4 py-2">
                <p className="text-xs font-semibold text-primary">{waiting.length ? "Needs you now" : "Your next action"}</p>
                <Link to={waiting.length ? "/c/$dealershipId/handoffs" : "/d/$dealershipId/leads"} params={{ dealershipId }} className="mt-1 flex min-h-11 items-center justify-between gap-3 font-semibold">
                  {waiting.length ? `${waiting.length} customer${waiting.length === 1 ? "" : "s"} waiting for a person` : "Review your customer journeys"}<span aria-hidden>→</span>
                </Link>
              </section>
            ),
            spotlight: <VehicleSpotlight dealershipId={dealershipId} leads={context.data?.leads ?? []} preferredCustomerId={context.data?.conversations.find((c) => c.id === waiting[0]?.conversation_id)?.customer_id ?? null} preview={preview} />,
            activity: <CustomerActivity dealershipId={dealershipId} me={user.id} queue={context.data?.queue ?? []} now={Date.now()} onPreview={(id) => setPreviewConv((c) => (c === id ? null : id))} previewId={previewConv} />,
          }} />
        <section aria-label="Today's appointments and sales meetings" className="border-t py-3"><h2 className="font-display text-lg font-semibold">Today’s Appointments</h2><Link to="/d/$dealershipId/calendar" params={{dealershipId}} className="inline-flex min-h-11 items-center text-sm text-primary">View appointments</Link><MeetingControls dealershipId={dealershipId} manager={isManager(roles)} /></section>
        <GamePlan dealershipId={dealershipId} me={user.id} />
        {isManager(roles) && <div><CollapsiblePanel id="overview-followups" title="Follow-up overview" icon={null} defaultOpen={false} summary="Queue and cadence status"><FollowUpCommandCenter dealershipId={dealershipId} compact /></CollapsiblePanel></div>}

      <CollapsiblePanel id="dealer-home-essentials" title="Dealership essentials" icon={null} defaultOpen={false} summary="Settings, team and inventory">
      <ol className="mt-3 divide-y">
        <SetupStep n={1} title="Complete dealership settings" done={!!dealership?.onboarding_completed} to={`/d/${dealershipId}/settings`} />
        <SetupStep n={2} title="Invite your sales team" done={(team.data?.length ?? 0) > 1} to={`/d/${dealershipId}/team`} />
        <SetupStep n={3} title="Import inventory" done={(counts.data?.vehicles ?? 0) > 0} to={`/d/${dealershipId}/inventory`} />
      </ol>
      </CollapsiblePanel>

      {isManager(roles) && user && <div className="mt-10"><RecentActivity dealershipId={dealershipId} userId={user.id} /></div>}
      </PanelPrefsProvider>
    </div>
    )}
    </DashboardAssistant>
  );
}

function SetupStep({ n, title, done, to }: { n: number; title: string; done: boolean; to: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 py-4 hover:text-primary">
        <span className={done ? "flex size-8 items-center justify-center rounded-full bg-success text-sm font-bold text-success-foreground" : "flex size-8 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground"}>
          {done ? "✓" : n}
        </span>
        <span className="font-medium">{title}</span>
      </Link>
    </li>
  );
}

function Stat({ label, value }: { label: string; value: number | null | undefined }) {
  return <div className="flex items-center gap-4"><p className="text-sm text-muted-foreground">{label}</p><p className="font-display text-2xl font-semibold">{value ?? "—"}</p></div>;
}
