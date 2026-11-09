import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Users, Calculator, Car, ChevronRight, AlertTriangle, Bell, CalendarDays, CheckCircle2, Clock, GraduationCap, MessageSquare, QrCode, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { teamQuery } from "@/lib/queries";
import { vehicleTitle, money } from "@/lib/inventory/queries";
import { customerName, label } from "@/lib/crm/queries";
import { useAssistantFocus, AskAssistantButton } from "@/components/assistant/AssistantDock";
import { MyBadge } from "@/components/crm/MyBadge";
import { copilot } from "@/lib/agents/copilot.functions";
import { Spotlight } from "@/components/crm/Spotlight";
import { MyTraining } from "@/components/academy/MyTraining";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My Day — DealerIQ Salesperson", "Your leads, handoffs, follow-ups, appointments, deals and AI copilot."),
  component: MyDay,
});

const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const fmt = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
function useNow() { const [n, setN] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), 30000); return () => clearInterval(t); }, []); return n; }

function MyDay() {
  const { dealershipId } = Route.useParams();
  const { user, roles, dealership } = useWorkspace(dealershipId);
  const manager = isManager(roles);
  const [scope, setScope] = useState<"mine" | "team">("mine");
  const qc = useQueryClient();
  const now = useNow();
  const me = user.id;
  const team = useQuery(teamQuery(dealershipId));
  const people = (team.data ?? []).filter((m) => m.active);
  const nameOf = (id: string | null) => { const p = people.find((m) => m.user_id === id)?.profile; return id === me ? "You" : id ? (p?.full_name || p?.email || "Teammate") : "Unassigned"; };
  const mine = scope === "mine";
  const [picked, setPicked] = useState<string | null>(null);

  const data = useQuery({
    queryKey: ["myday", dealershipId, scope],
    refetchInterval: 30000,
    queryFn: async () => {
      const own = <T extends { eq: (c: string, v: string) => T }>(q: T, col = "assigned_to") => (mine ? q.eq(col, me) : q);
      const [queue, customers, convs, reads, tasks, appts, deals] = await Promise.all([
        supabase.rpc("handoff_queue", { _dealership_id: dealershipId }),
        own(supabase.from("customers").select("*").eq("dealership_id", dealershipId)).order("created_at", { ascending: false }),
        own(supabase.from("conversations").select("id, customer_id, last_message_at, status, assigned_to, handoff_status, customer:customers(first_name, last_name)").eq("dealership_id", dealershipId).neq("status", "closed")),
        supabase.from("conversation_reads").select("conversation_id, last_read_at").eq("user_id", me),
        own(supabase.from("sales_tasks").select("*, customer:customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("status", "open")).order("due_at"),
        own(supabase.from("appointments").select("*, customer:customers(first_name, last_name), vehicle:vehicles(year, make, model, trim_level)").eq("dealership_id", dealershipId).eq("status", "scheduled")).order("starts_at"),
        own(supabase.from("deals").select("id, status, updated_at, created_by, customer:customers(first_name, last_name), vehicle:vehicles(year, make, model, trim_level), pencils:deal_pencils(results, created_at)").eq("dealership_id", dealershipId), "created_by").order("updated_at", { ascending: false }),
      ]);
      for (const r of [queue, customers, convs, reads, tasks, appts, deals]) if (r.error) throw r.error;
      return { queue: queue.data ?? [], customers: customers.data ?? [], convs: convs.data ?? [], reads: reads.data ?? [], tasks: tasks.data ?? [], appts: appts.data ?? [], deals: deals.data ?? [] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["myday", dealershipId] });

  const d = data.data;
  const readMap = new Map((d?.reads ?? []).map((r) => [r.conversation_id, r.last_read_at]));
  const unread = (d?.convs ?? []).filter((c) => { const r = readMap.get(c.id); return !r || new Date(c.last_message_at) > new Date(r); });
  const endOfDay = new Date(now); endOfDay.setHours(23, 59, 59, 999);
  const dueTasks = (d?.tasks ?? []).filter((t) => new Date(t.due_at) <= endOfDay);
  const todayAppts = (d?.appts ?? []).filter((a) => new Date(a.starts_at) <= endOfDay && new Date(a.ends_at) >= new Date(new Date(now).setHours(0, 0, 0, 0)));
  const activeDeals = (d?.deals ?? []).filter((x) => !["sold", "lost"].includes(x.status));
  const waiting = (d?.queue ?? []).filter((h) => h.status === "requested");
  const overdue = waiting.filter((h) => h.sla_due_at && new Date(h.sla_due_at).getTime() < now);
  const toAck = (d?.queue ?? []).filter((h) => h.status === "claimed" && h.claimed_by === me);

  const openLeads = (d?.customers ?? []).filter((c) => !["sold", "lost"].includes(c.status));
  const waitingIds = new Set(waiting.map((h) => (d?.convs ?? []).find((c) => c.id === h.conversation_id)?.customer_id).filter(Boolean));
  const queueLeads = [...openLeads].sort((a, b) => Number(waitingIds.has(b.id)) - Number(waitingIds.has(a.id)));
  const spotId = picked && queueLeads.some((c) => c.id === picked) ? picked : queueLeads[0]?.id ?? null;

  if (data.isLoading) return <p role="status" className="text-muted-foreground">Loading your day…</p>;
  if (data.error) return <p className="text-destructive">Couldn't load your day: {(data.error as Error).message}</p>;

  return (
    <>
      <PageHeader eyebrow={`Salesperson command center · ${dealership?.name ?? ""}`} title={`${new Date(now).getHours() < 12 ? "Good morning" : new Date(now).getHours() < 17 ? "Good afternoon" : "Good evening"} — here's your day`} description={`${new Date(now).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })} · ${mine ? "Your customers" : "Whole team"} · ${waiting.length} handoff${waiting.length === 1 ? "" : "s"} waiting`} action={<MyBadge dealershipId={dealershipId} />} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          { to: "/d/$dealershipId/leads", label: "Leads", hint: "Add or find a customer", icon: Users, tone: "blue" },
          { to: "/d/$dealershipId/conversations", label: "Inbox", hint: `${unread.length} unread`, icon: MessageSquare, tone: "orange" },
          { to: "/d/$dealershipId/deals", label: "Deal desk", hint: `${activeDeals.length} working`, icon: Calculator, tone: "green" },
          { to: "/c/$dealershipId/inventory", label: "Inventory", hint: "Photos, prices, VINs", icon: Car, tone: "purple" },
        ] as const).map((a) => (
          <Link key={a.label} to={a.to} params={{ dealershipId }} className="group flex items-center gap-3 rounded-xl border bg-card p-3 shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/40">
            <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${TONES[a.tone]}`}><a.icon className="size-5" /></span>
            <span className="min-w-0"><span className="block text-sm font-bold">{a.label}</span><span className="block truncate text-[11px] text-muted-foreground">{a.hint}</span></span>
            <ChevronRight className="ml-auto size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </Link>
        ))}
      </div>
      {manager && (
        <div className="mb-4 flex gap-1" role="radiogroup" aria-label="Scope">
          <Button size="sm" variant={mine ? "default" : "outline"} onClick={() => setScope("mine")} role="radio" aria-checked={mine}>Mine</Button>
          <Button size="sm" variant={!mine ? "default" : "outline"} onClick={() => setScope("team")} role="radio" aria-checked={!mine}>Team</Button>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile tone="orange" icon={<Bell className="h-4 w-4" />} label="Handoffs waiting" value={waiting.length} alert={overdue.length > 0} sub={overdue.length ? `${overdue.length} past 15-min target` : "Reply target 15 min"} />
        <Tile tone="blue" icon={<MessageSquare className="h-4 w-4" />} label="Unread conversations" value={unread.length} />
        <Tile tone="purple" icon={<Clock className="h-4 w-4" />} label="Follow-ups due" value={dueTasks.length} alert={dueTasks.some((t) => new Date(t.due_at).getTime() < now)} sub="Today or overdue" />
        <Tile tone="green" icon={<CalendarDays className="h-4 w-4" />} label="Appointments today" value={todayAppts.length} />
        <Tile tone="orange" icon={<CheckCircle2 className="h-4 w-4" />} label="Active deals" value={activeDeals.length} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <HandoffQueue dealershipId={dealershipId} queue={d!.queue} now={now} me={me} manager={manager} people={people} nameOf={nameOf} onChange={refresh} toAck={toAck} />
          <Panel title="My lead queue" action={<Link to="/d/$dealershipId/leads" params={{ dealershipId }} className="text-sm underline">All leads</Link>}>
            <p className="mb-2 text-xs text-muted-foreground">Pick a customer to load them in the spotlight below. Waiting handoffs are listed first.</p>
            <ul className="space-y-1.5 text-sm" role="listbox" aria-label="Lead queue">
              {queueLeads.slice(0, 12).map((c) => (
                <li key={c.id}>
                  <button type="button" role="option" aria-selected={spotId === c.id} onClick={() => setPicked(c.id)} className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition hover:border-primary/50 hover:bg-card ${spotId === c.id ? "border-primary bg-primary/5" : "border-border/60 bg-muted/30"}`}>
                    <span className="flex items-center gap-2 font-medium"><span className="grid size-7 place-items-center rounded-full bg-kpi-blue/15 text-[10px] font-bold text-kpi-blue">{customerName(c).split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>{customerName(c)} <Badge variant="secondary">{label(c.status)}</Badge>{waitingIds.has(c.id) && <Badge variant="destructive">Handoff waiting</Badge>}</span>
                    <span className="text-xs text-muted-foreground">{mine ? `Added ${new Date(c.created_at).toLocaleDateString()}` : nameOf(c.assigned_to)}</span>
                  </button>
                </li>
              ))}
              {!queueLeads.length && <li className="py-3 text-muted-foreground">No assigned leads yet. Claim a handoff or add a lead.</li>}
            </ul>
          </Panel>
          <Panel title={`Unread conversations (${unread.length})`} action={<Link to="/d/$dealershipId/conversations" params={{ dealershipId }} className="text-sm underline">Inbox</Link>}>
            <ul className="divide-y text-sm">
              {unread.slice(0, 8).map((c) => (
                <li key={c.id} className="flex justify-between py-2"><span className="font-medium">{customerName(c.customer)}</span><span className="text-xs text-muted-foreground">{fmt(c.last_message_at)}</span></li>
              ))}
              {!unread.length && <li className="py-3 text-muted-foreground">All caught up.</li>}
            </ul>
          </Panel>
          <Tasks dealershipId={dealershipId} me={me} tasks={d!.tasks} customers={d!.customers} now={now} onChange={refresh} />
          <Appointments dealershipId={dealershipId} me={me} appts={d!.appts} customers={d!.customers} onChange={refresh} />
          <Panel title="Active deals" action={<Link to="/d/$dealershipId/deals" params={{ dealershipId }} className="text-sm underline">Deal desk</Link>}>
            <ul className="divide-y text-sm">
              {activeDeals.slice(0, 8).map((x) => {
                const last = [...(x.pencils ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)).at(-1)?.results as { monthlyPayment?: number } | undefined;
                return (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link to="/d/$dealershipId/deals/$dealId" params={{ dealershipId, dealId: x.id }} className="font-medium underline-offset-2 hover:underline">{customerName(x.customer)} · {x.vehicle ? vehicleTitle(x.vehicle) : "No vehicle"}</Link>
                    <span className="text-xs">{label(x.status)} · {x.pencils?.length ?? 0} pencils{last?.monthlyPayment ? ` · ${money(last.monthlyPayment)}/mo` : ""}</span>
                  </li>
                );
              })}
              {!activeDeals.length && <li className="py-3 text-muted-foreground">No active deals.</li>}
            </ul>
          </Panel>
        </div>
        <div className="space-y-6">
          <Copilot dealershipId={dealershipId} me={me} customers={d!.customers} timezone={dealership?.timezone ?? "America/Chicago"} onChange={refresh} />
          <Performance me={me} deals={d!.deals} customers={d!.customers} queueClaimed={d!.convs} mine={mine} />
          <Panel title="My digital card & QR"><p className="flex gap-2 text-sm text-muted-foreground"><QrCode className="h-5 w-5 shrink-0" />Your card, QR, views and contact requests live on My Card & Profile.</p></Panel>
          <MyTraining />
        </div>
      </div>
      <div className="mt-6">{spotId ? <Spotlight key={spotId} dealershipId={dealershipId} customerId={spotId} me={me} /> : <Panel title="Customer & Vehicle Spotlight"><p className="text-sm text-muted-foreground">No leads to spotlight yet.</p></Panel>}</div>
    </>
  );
}

const TONES = { blue: "bg-kpi-blue/15 text-kpi-blue", orange: "bg-kpi-orange/15 text-kpi-orange", green: "bg-kpi-green/15 text-kpi-green", purple: "bg-kpi-purple/15 text-kpi-purple" } as const;
const BARS = { blue: "bg-kpi-blue", orange: "bg-kpi-orange", green: "bg-kpi-green", purple: "bg-kpi-purple" } as const;
function Tile({ icon, label: l, value, sub, alert, tone = "blue" }: { icon: React.ReactNode; label: string; value: number; sub?: string; alert?: boolean; tone?: keyof typeof TONES }) {
  return (
    <div className={`relative overflow-hidden rounded-xl border bg-gradient-to-br from-card to-muted/60 p-4 shadow-card ${alert ? "border-destructive ring-2 ring-destructive/20" : ""}`}>
      <span className={`absolute inset-x-0 top-0 h-1 ${BARS[tone]}`} />
      <div className="flex items-center justify-between"><p className="text-xs font-medium text-muted-foreground">{l}</p><span className={`grid size-8 place-items-center rounded-lg ${TONES[tone]}`}>{icon}</span></div>
      <p className="mt-2 font-display text-4xl font-extrabold tracking-tight">{value}</p>
      {sub && <p className={`text-xs ${alert ? "text-destructive" : "text-muted-foreground"}`}>{sub}</p>}
    </div>
  );
}
function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-card">
      <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3"><h2 className="flex items-center gap-2 font-semibold"><span className="h-4 w-1 rounded-full bg-primary" />{title}</h2>{action}</div>
      <div className="p-4">{children}</div>
    </section>
  );
}

type QueueRow = { conversation_id: string; customer_first_name: string; channel: string; reason: string | null; status: string; requested_at: string | null; sla_due_at: string | null; claimed_by: string | null; claimed_at: string | null; ack_at: string | null };

function HandoffQueue({ dealershipId, queue, now, me, manager, people, nameOf, onChange, toAck }: {
  dealershipId: string; queue: QueueRow[]; now: number; me: string; manager: boolean;
  people: { id: string; user_id: string }[]; nameOf: (id: string | null) => string; onChange: () => void; toAck: QueueRow[];
}) {
  async function claim(id: string) {
    const { error } = await supabase.rpc("claim_handoff", { _conversation_id: id });
    if (error) toast.error(error.message); else { toast.success("Claimed. It's yours now; read the history and acknowledge."); onChange(); }
  }
  async function reassign(convId: string, userId: string) {
    const { data: conv } = await supabase.from("conversations").select("customer_id").eq("id", convId).single();
    const a = await supabase.from("conversations").update({ assigned_to: userId }).eq("id", convId);
    const b = conv ? await supabase.from("customers").update({ assigned_to: userId }).eq("id", conv.customer_id) : { error: null };
    if (a.error || b.error) toast.error((a.error ?? b.error)!.message); else { toast.success("Reassigned. Logged in activity."); onChange(); }
  }
  return (
    <Panel title="Dave → salesperson handoffs">
      {toAck.map((h) => <AckCard key={h.conversation_id} dealershipId={dealershipId} h={h} me={me} onChange={onChange} />)}
      <ul className="divide-y text-sm">
        {queue.filter((h) => !(h.status === "claimed" && h.claimed_by === me)).map((h) => {
          const due = h.sla_due_at ? new Date(h.sla_due_at).getTime() : null;
          const mins = due ? Math.round((due - now) / 60000) : null;
          return (
            <li key={h.conversation_id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="mr-auto">
                <div className="font-medium">{h.customer_first_name} <span className="text-xs text-muted-foreground">via {label(h.channel)}</span></div>
                <div className="text-xs text-muted-foreground">{h.reason || "No reason given"} · requested {h.requested_at ? fmt(h.requested_at) : "—"}</div>
              </div>
              {h.status === "requested" ? (
                <>
                  <Badge variant={mins != null && mins < 0 ? "destructive" : "secondary"}>{mins == null ? "No target" : mins < 0 ? `${-mins} min overdue` : `${mins} min left`}</Badge>
                  <Button size="sm" onClick={() => claim(h.conversation_id)}>Claim</Button>
                </>
              ) : <Badge variant="outline">Claimed by {nameOf(h.claimed_by)}{h.ack_at ? " · acknowledged" : ""}</Badge>}
              {manager && (
                <select aria-label="Reassign handoff" className={sel} defaultValue="" onChange={(e) => e.target.value && reassign(h.conversation_id, e.target.value)}>
                  <option value="">Reassign…</option>{people.map((p) => <option key={p.id} value={p.user_id}>{nameOf(p.user_id)}</option>)}
                </select>
              )}
            </li>
          );
        })}
        {!queue.length && <li className="py-3 text-muted-foreground">No handoffs waiting.</li>}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Dave's automatic customer chat isn't switched on yet, so handoffs come from staff using "Request salesperson" in Conversations.</p>
    </Panel>
  );
}

function AckCard({ dealershipId, h, me, onChange }: { dealershipId: string; h: QueueRow; me: string; onChange: () => void }) {
  const msgs = useQuery({ queryKey: ["messages", h.conversation_id], queryFn: async () => {
    const { data, error } = await supabase.from("conversation_messages").select("*").eq("conversation_id", h.conversation_id).order("created_at"); if (error) throw error; return data; } });
  async function ack() {
    const { error } = await supabase.from("conversations").update({ handoff_status: "acknowledged" }).eq("id", h.conversation_id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("conversation_reads").upsert({ user_id: me, conversation_id: h.conversation_id, last_read_at: new Date().toISOString() });
    toast.success("Acknowledged."); onChange();
  }
  return (
    <div className="mb-3 rounded-md border-2 border-primary p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div><b>{h.customer_first_name}</b> · claimed {h.claimed_at ? fmt(h.claimed_at) : ""} · {h.reason || "no reason"}</div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" asChild><Link to="/d/$dealershipId/conversations" params={{ dealershipId }}>Open inbox</Link></Button>
          <Button size="sm" onClick={ack}>I've read it: acknowledge</Button>
        </div>
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded bg-muted/40 p-2 text-sm">
        {(msgs.data ?? []).map((m) => (
          <div key={m.id} className={m.kind === "system" ? "text-center text-xs text-muted-foreground" : ""}>
            {m.kind !== "system" && <span className="text-xs font-medium text-muted-foreground">{m.kind === "note" ? "Note" : label(m.kind)} · {fmt(m.created_at)}: </span>}{m.body}
          </div>
        ))}
      </div>
    </div>
  );
}

type Cust = { id: string; first_name: string; last_name: string | null; status: string; assigned_to: string | null; created_at: string };

function Tasks({ dealershipId, me, tasks, customers, now, onChange }: { dealershipId: string; me: string; tasks: { id: string; title: string; due_at: string; kind: string; source: string; assigned_to: string; customer: { first_name: string; last_name: string | null } | null }[]; customers: Cust[]; now: number; onChange: () => void }) {
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    const { error } = await supabase.from("sales_tasks").insert({ dealership_id: dealershipId, assigned_to: me, created_by: me, title: String(f.get("title")).trim(), kind: String(f.get("kind")), due_at: new Date(String(f.get("due"))).toISOString(), customer_id: String(f.get("cust")) || null });
    if (error) toast.error(error.message); else { form.reset(); onChange(); }
  }
  async function done(id: string) {
    const { error } = await supabase.from("sales_tasks").update({ status: "done", completed_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error(error.message); else onChange();
  }
  return (
    <Panel title="Follow-ups & tasks">
      <ul className="mb-3 divide-y text-sm">
        {tasks.slice(0, 12).map((t) => {
          const late = new Date(t.due_at).getTime() < now;
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
              <Button size="sm" variant="outline" onClick={() => done(t.id)} aria-label={`Mark ${t.title} done`}>Done</Button>
              <span className="mr-auto">{t.title}{t.customer ? ` · ${customerName(t.customer)}` : ""} {t.source === "copilot" && <Badge variant="secondary">Copilot</Badge>}</span>
              <span className={`text-xs ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{late && <AlertTriangle className="mr-1 inline h-3 w-3" />}{fmt(t.due_at)}</span>
            </li>
          );
        })}
        {!tasks.length && <li className="py-3 text-muted-foreground">No open follow-ups.</li>}
      </ul>
      <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]">
        <Input name="title" required maxLength={200} placeholder="Call back about trade value" aria-label="Task" />
        <select name="kind" className={sel} aria-label="Task type">{["follow_up", "call", "email", "task", "deal_handoff"].map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>
        <select name="cust" className={sel} aria-label="Task customer"><option value="">No customer</option>{customers.map((c) => <option key={c.id} value={c.id}>{customerName(c)}</option>)}</select>
        <Input name="due" type="datetime-local" required aria-label="Due" />
        <Button type="submit">Add</Button>
      </form>
    </Panel>
  );
}

function Appointments({ dealershipId, me, appts, customers, onChange }: { dealershipId: string; me: string; appts: { id: string; kind: string; starts_at: string; source: string; customer: { first_name: string; last_name: string | null } | null; vehicle: { year: number | null; make: string | null; model: string | null; trim_level: string | null } | null }[]; customers: Cust[]; onChange: () => void }) {
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    const start = new Date(String(f.get("start")));
    const { error } = await supabase.from("appointments").insert({ dealership_id: dealershipId, assigned_to: me, created_by: me, customer_id: String(f.get("cust")), kind: String(f.get("kind")), starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 60 * 60000).toISOString() });
    if (error) toast.error(error.message); else { form.reset(); onChange(); }
  }
  async function setStatus(id: string, status: string) {
    const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else onChange();
  }
  return (
    <Panel title="Upcoming appointments">
      <ul className="mb-3 divide-y text-sm">
        {appts.slice(0, 10).map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="mr-auto"><b>{fmt(a.starts_at)}</b> · {label(a.kind)} · {customerName(a.customer)}{a.vehicle ? ` · ${vehicleTitle(a.vehicle)}` : ""} {a.source === "copilot" && <Badge variant="secondary">Copilot</Badge>}</span>
            <AskAssistantButton focus={{ type: "appointment", id: a.id, label: customerName(a.customer) }} />
            <Button size="sm" variant="ghost" onClick={() => setStatus(a.id, "completed")}>Showed</Button>
            <Button size="sm" variant="ghost" onClick={() => setStatus(a.id, "no_show")}>No-show</Button>
          </li>
        ))}
        {!appts.length && <li className="py-3 text-muted-foreground">Nothing scheduled.</li>}
      </ul>
      <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <select name="cust" required className={sel} aria-label="Appointment customer"><option value="">Customer…</option>{customers.map((c) => <option key={c.id} value={c.id}>{customerName(c)}</option>)}</select>
        <select name="kind" className={sel} aria-label="Appointment type">{["test_drive", "visit", "delivery", "phone"].map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>
        <Input name="start" type="datetime-local" required aria-label="Appointment time" />
        <Button type="submit">Schedule</Button>
      </form>
    </Panel>
  );
}

function Performance({ me, deals, customers, queueClaimed, mine }: { me: string; deals: { status: string; updated_at: string; created_by: string }[]; customers: Cust[]; queueClaimed: unknown[]; mine: boolean }) {
  const since = Date.now() - 30 * 86400000;
  const sold = deals.filter((x) => x.status === "sold" && new Date(x.updated_at).getTime() > since && (!mine || x.created_by === me)).length;
  const newLeads = customers.filter((c) => new Date(c.created_at).getTime() > since).length;
  const working = deals.filter((x) => !["sold", "lost"].includes(x.status)).length;
  return (
    <Panel title="Last 30 days">
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div><dt className="text-xs text-muted-foreground">New leads</dt><dd className="font-display text-2xl font-bold">{newLeads}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Deals working</dt><dd className="font-display text-2xl font-bold">{working}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Sold</dt><dd className="font-display text-2xl font-bold">{sold}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">Counted from real records only. {queueClaimed.length} open conversations in view.</p>
    </Panel>
  );
}

type CopilotOut = Awaited<ReturnType<typeof copilot>>;

function Copilot({ dealershipId, me, customers, timezone, onChange }: { dealershipId: string; me: string; customers: Cust[]; timezone: string; onChange: () => void }) {
  const run = useServerFn(copilot);
  const [cust, setCust] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [out, setOut] = useState<CopilotOut | null>(null);
  const [draft, setDraft] = useState("");
  const vehicles = useQuery({ queryKey: ["copilot-vehicles", dealershipId], queryFn: async () => {
    const { data } = await supabase.from("vehicles").select("id, year, make, model, trim_level, price, stock_number").eq("dealership_id", dealershipId); return data ?? []; } });
  const vName = useMemo(() => new Map((vehicles.data ?? []).map((v) => [v.id, `${vehicleTitle(v)} · ${v.stock_number ?? ""} · ${money(v.price)}`])), [vehicles.data]);

  async function go(action: "coach" | "summarize" | "draft" | "prioritize" | "suggest_vehicles" | "schedule" | "suggest_training") {
    if (["summarize", "draft", "schedule"].includes(action) && !cust) { toast.error("Pick a customer first."); return; }
    if (["coach", "draft", "suggest_vehicles", "schedule", "suggest_training"].includes(action) && !text.trim()) { toast.error("Type what you need in the box."); return; }
    setBusy(action); setOut(null);
    try {
      const payload =
        action === "summarize" ? { action, dealershipId, customerId: cust } :
        action === "draft" ? { action, dealershipId, customerId: cust, intent: text.trim(), channel: "text" as const } :
        action === "prioritize" ? { action, dealershipId } :
        action === "coach" ? { action, dealershipId, question: text.trim(), ...(cust ? { customerId: cust } : {}) } :
        action === "suggest_training" ? { action, dealershipId, need: text.trim(), ...(cust ? { customerId: cust } : {}) } :
        action === "suggest_vehicles" ? { action, dealershipId, wants: text.trim(), ...(cust ? { customerId: cust } : {}) } :
        { action, dealershipId, customerId: cust, request: text.trim(), timezone, now: new Date().toISOString() };
      const res = await run({ data: payload });
      setOut(res); if (res.kind === "draft") setDraft(res.text);
    } catch { setOut({ kind: "error", text: "Something went wrong." }); }
    setBusy(null);
  }
  async function confirmAppt(p: { starts_at: string; minutes: number; kind: string; notes: string }) {
    const start = new Date(p.starts_at);
    const { error } = await supabase.from("appointments").insert({ dealership_id: dealershipId, customer_id: cust, assigned_to: me, created_by: me, kind: p.kind, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + p.minutes * 60000).toISOString(), notes: p.notes || null, source: "copilot" });
    if (error) { toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: me, action: "copilot.appointment_confirmed", entity: "customer", entity_id: cust, details: { starts_at: p.starts_at, kind: p.kind } });
    toast.success("Appointment saved."); setOut(null); onChange();
  }
  async function makeTask(title: string) {
    const { error } = await supabase.from("sales_tasks").insert({ dealership_id: dealershipId, assigned_to: me, created_by: me, title: title.slice(0, 200), kind: "follow_up", due_at: new Date(Date.now() + 86400000).toISOString(), customer_id: cust || null, source: "copilot" });
    if (error) toast.error(error.message); else { toast.success("Follow-up added for tomorrow."); onChange(); }
  }
  async function logDraft() {
    const { data: conv } = await supabase.from("conversations").select("id, dealership_id").eq("customer_id", cust).order("last_message_at", { ascending: false }).limit(1).maybeSingle();
    if (!conv) { toast.error("No conversation for this customer."); return; }
    const { error } = await supabase.from("conversation_messages").insert({ dealership_id: dealershipId, conversation_id: conv.id, kind: "staff", body: draft, author_id: me });
    if (error) toast.error(error.message); else toast.success("Logged in the conversation. Send it yourself from your phone or email.");
  }

  return (
    <section className="rounded-lg border-2 border-primary/40 bg-card p-4 shadow-card">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4" />Sales copilot <Badge variant="secondary">Closer</Badge></h2>
      <p className="mb-3 text-xs text-muted-foreground">Suggestions only. Nothing is sent to customers, and every action asks you first and is logged. Never promises financing.</p>
      <div className="space-y-2">
        <Label htmlFor="cp-cust" className="text-xs">Customer</Label>
        <select id="cp-cust" value={cust} onChange={(e) => setCust(e.target.value)} className={`${sel} w-full`}>
          <option value="">Choose a customer…</option>{customers.map((c) => <option key={c.id} value={c.id}>{customerName(c)}</option>)}
        </select>
        <Textarea aria-label="Copilot request" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder='e.g. "how do I handle \"payment too high\"?", "AWD SUV under $35k", "test drive Saturday 10am"' />
        <div className="flex flex-wrap gap-1">
          <Button size="sm" disabled={!!busy} onClick={() => go("coach")}>Ask Closer</Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => go("summarize")}>Summarize lead</Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => go("draft")}>Draft text</Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => go("prioritize")}>Prioritize my day</Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => go("suggest_vehicles")}>Match in-stock cars</Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => go("schedule")}>Propose appointment</Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => go("suggest_training")}>Suggest training</Button>
        </div>
        <p className="text-[11px] text-muted-foreground">Payment scenarios: ask Dave inside any deal. Training suggestions come only from real Academy courses.</p>
      </div>
      {busy && <p role="status" className="mt-3 text-sm text-muted-foreground">Working…</p>}
      {out && (
        <div className="mt-3 rounded-md bg-muted/50 p-3 text-sm">
          {out.kind === "text" && <><p className="whitespace-pre-wrap">{out.text}</p><Button size="sm" variant="ghost" onClick={() => makeTask("Next step from copilot summary")}>Add follow-up for tomorrow</Button></>}
          {out.kind === "error" && <p className="text-destructive">{out.text}</p>}
          {out.kind === "draft" && (<>
            <Textarea aria-label="Draft" rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} />
            {out.warnings.map((w) => <p key={w} className="text-xs text-destructive">{w}</p>)}
            <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => navigator.clipboard.writeText(draft).then(() => toast.success("Copied."))}>Copy</Button><Button size="sm" variant="outline" onClick={logDraft}>Log as sent by me</Button></div>
          </>)}
          {out.kind === "priorities" && (<><ol className="list-decimal space-y-1 pl-5">{out.items.map((p) => <li key={p.ref}><span className="text-xs text-muted-foreground">{label(p.ref.split(":")[0]!)}</span> {p.reason}</li>)}</ol>{out.text && <p className="mt-2 text-xs">{out.text}</p>}</>)}
          {out.kind === "vehicles" && (<><ul className="space-y-1">{out.items.map((p) => <li key={p.id}><b>{vName.get(p.id) ?? "Vehicle"}</b>: {p.reason}</li>)}</ul>{!out.items.length && <p>{out.text || "No good matches in stock."}</p>}</>)}
          {out.kind === "training" && (<>
            <ul className="space-y-2">{out.items.map((t) => <li key={t.id}><a href={t.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">{t.title} ↗</a><p className="text-xs">{t.reason}</p></li>)}</ul>
            {!out.items.length && <p>{out.text || "No Academy course fits this yet."}</p>}
            <p className="mt-1 text-[11px] text-muted-foreground">Opens DealerIQ Academy; sign in there to track progress.</p>
          </>)}
          {out.kind === "appointment" && (out.proposal ? (<>
            <p><b>{label(out.proposal.kind)}</b> on <b>{fmt(out.proposal.starts_at)}</b> for {out.proposal.minutes} min{out.proposal.notes ? `: ${out.proposal.notes}` : ""}.</p>
            <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => out.kind === "appointment" && out.proposal && confirmAppt(out.proposal)}>Confirm & save</Button><Button size="sm" variant="ghost" onClick={() => setOut(null)}>Cancel</Button></div>
            <p className="mt-1 text-[11px] text-muted-foreground">Saving doesn't notify the customer.</p>
          </>) : <p>{out.text}</p>)}
        </div>
      )}
    </section>
  );
}
