import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Car, Phone, Mail, MessageSquare, CalendarPlus, FileText, Sparkles, UserRound, Repeat, ArrowRight, CalendarDays, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { HandoffBody } from "@/components/crm/HandoffControls";
import { Hs36GiftButton } from "@/components/hs36/Hs36Gift";
import { LeadFollowUpTimeline } from "@/components/followup/LeadFollowUpTimeline";
import { vehicleTitle, money } from "@/lib/inventory/queries";
import { SpotlightPhoto } from "@/components/inventory/SpotlightPhoto";
import { spotlightPhotoCandidates } from "@/lib/inventory/spotlight-photo";
import { customerName, label } from "@/lib/crm/queries";
import { nextAction } from "@/lib/crm/next-action";
import { copilot } from "@/lib/agents/copilot.functions";
import { latestInquiryVehicle } from "@/lib/crm/inquiry-context";
import { useWorkspace } from "@/lib/use-workspace";
import { canDeskDeals } from "@/lib/workspace-access";

const fmt = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Bottom panel: the selected customer, their real interested vehicle and what to do next. All reads run under RLS as the signed-in user. */
export function Spotlight({ dealershipId, customerId, me, embedded = false }: { dealershipId: string; customerId: string; me: string; embedded?: boolean }) {
  const { roles } = useWorkspace(dealershipId);
  const desk = canDeskDeals(roles);
  const qc = useQueryClient();
  const run = useServerFn(copilot);
  const [summary, setSummary] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [when, setWhen] = useState("");
  const q = useQuery({
    queryKey: ["spotlight", customerId, dealershipId, desk],
    queryFn: async () => {
      const { data: c, error } = await supabase.from("customers").select("id, first_name, last_name, email, phone, status, source, assigned_to, vehicle_id, created_at").eq("id", customerId).maybeSingle();
      if (error) throw error;
      if (!c) return null;
      const dealRes = desk ? await supabase.from("deals").select("id, status, vehicle_id, deal_trades(description, allowance, payoff, acv)").eq("customer_id", c.id).order("updated_at", { ascending: false }).limit(1) : { data: [] };
      const vehicleId = await latestInquiryVehicle(dealershipId, c.id, c.vehicle_id ?? dealRes.data?.[0]?.vehicle_id ?? null);
      const [veh, conv, tasks, appts, dealer] = await Promise.all([
        vehicleId ? supabase.from("vehicles").select("id, year, make, model, trim_level, vin, stock_number, price, mileage, status, vehicle_photos(storage_path, position, caption, approved)").eq("dealership_id", dealershipId).eq("id", vehicleId).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from("conversations").select("id, handler, handoff_status, handoff_claimed_by, channel").eq("customer_id", c.id).order("last_message_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("sales_tasks").select("title, due_at").eq("customer_id", c.id).eq("status", "open").order("due_at").limit(5),
        supabase.from("appointments").select("kind, starts_at, status").eq("customer_id", c.id).eq("status", "scheduled").gte("starts_at", new Date().toISOString()).order("starts_at").limit(3),
        supabase.from("dealerships").select("name").eq("id", dealershipId).maybeSingle(),
      ]);
      const msgs = conv.data ? (await supabase.from("conversation_messages").select("id, kind, body, created_at").eq("conversation_id", conv.data.id).order("created_at", { ascending: false }).limit(12)).data ?? [] : [];
      const v = veh.data;
      if (dealer.error) throw dealer.error;
      const testInventory = /\btest data\b|\bsynthetic\b/i.test(dealer.data?.name ?? "");
      const cover = v ? spotlightPhotoCandidates(v.vehicle_photos ?? [], dealershipId, v.id, testInventory)[0] : undefined;
      return { c, v, cover, testInventory, conv: conv.data, msgs: msgs.reverse(), tasks: tasks.data ?? [], appts: appts.data ?? [], deal: dealRes.data?.[0] ?? null };
    },
  });
  if (q.isLoading) return <section className="rounded-xl border bg-card p-6 shadow-card" role="status">Loading spotlight…</section>;
  if (!q.data) return <section className="rounded-xl border bg-card p-6 text-muted-foreground shadow-card">This customer isn't available to you.</section>;
  const { c, v, cover, testInventory, conv, msgs, tasks, appts, deal } = q.data;
  const now = Date.now();
  const overdue = tasks.find((t) => new Date(t.due_at).getTime() < now);
  const trade = deal?.deal_trades?.[0];
  const next = nextAction({ handoffStatus: conv?.handoff_status ?? null, handoffClaimedByMe: conv?.handoff_claimed_by === me, hasUpcomingAppointment: appts.length > 0, overdueTask: overdue?.title ?? null, openTask: tasks[0]?.title ?? null, dealStatus: deal?.status ?? null, hasVehicle: !!v, hasContact: !!(c.phone || c.email) });

  async function summarize() {
    setSummarizing(true);
    const r = await run({ data: { action: "summarize", dealershipId, customerId } }).catch(() => ({ kind: "error" as const, text: "Couldn't summarize right now." }));
    setSummarizing(false); setSummary(r.text);
  }
  async function scheduleTestDrive() {
    if (!when) { toast.error("Pick a date and time."); return; }
    const start = new Date(when);
    const { error } = await supabase.from("appointments").insert({ dealership_id: dealershipId, customer_id: c.id, vehicle_id: v?.id ?? null, assigned_to: me, created_by: me, kind: "test_drive", starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 60 * 60000).toISOString() });
    if (error) toast.error(error.message); else { toast.success("Test drive scheduled."); setWhen(""); qc.invalidateQueries({ queryKey: ["spotlight", customerId] }); qc.invalidateQueries({ queryKey: ["myday", dealershipId] }); }
  }

  return (
    <section className={embedded ? "-mx-5 -mb-5 -mt-4 overflow-hidden" : "overflow-hidden rounded-2xl border-2 border-primary/30 bg-card shadow-card"} aria-label="Customer and vehicle spotlight">
      <div className={embedded ? "flex flex-wrap items-center justify-end gap-2 border-b bg-muted/40 px-4 py-2" : "flex flex-wrap items-center justify-between gap-2 border-b bg-sidebar px-4 py-3 text-sidebar-accent-foreground"}>
        {!embedded && <h2 className="flex items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><Car className="size-4" /></span><span><span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-primary">Featured customer</span>Customer & Vehicle Spotlight</span></h2>}
        <div className="flex flex-wrap gap-2 text-foreground">
          <Button size="sm" variant="outline" asChild><Link to="/d/$dealershipId/leads" params={{ dealershipId }}><UserRound className="mr-1 size-4" />View lead</Link></Button>
          <Button size="sm" variant="outline" asChild><Link to="/d/$dealershipId/conversations" params={{ dealershipId }}><MessageSquare className="mr-1 size-4" />Open conversation</Link></Button>
          {deal && <Button size="sm" asChild><Link to="/d/$dealershipId/deals/$dealId" params={{ dealershipId, dealId: deal.id }}><FileText className="mr-1 size-4" />Open deal</Link></Button>}
          {(c.status === "sold" || deal?.status === "sold" || deal?.status === "approved") && <Hs36GiftButton dealershipId={dealershipId} customerId={c.id} dealId={deal?.id ?? null} size="sm" />}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-0 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {/* Vehicle */}
        <div className="min-w-0 border-b p-4 lg:border-b-0 lg:border-r">
          <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-gradient-to-br from-sidebar to-sidebar-accent text-sidebar-foreground ring-1 ring-border">
            <SpotlightPhoto key={`${dealershipId}/${v?.id}/${cover?.storage_path}`} path={cover?.storage_path ?? null} title={v ? vehicleTitle(v) : "No vehicle linked"} testInventory={testInventory} />
            {v && <Badge className="absolute right-2 top-2">{label(v.status)}</Badge>}
          </div>
          {v ? (
            <div className="mt-3 space-y-1">
              <p className="font-display text-lg font-bold leading-tight">{vehicleTitle(v)}</p>
              <p className="font-display text-2xl font-bold text-primary">{money(v.price)}</p>
              <p className="text-xs text-muted-foreground">Stock {v.stock_number ?? "—"}{v.mileage != null ? ` · ${v.mileage.toLocaleString()} mi` : ""}</p>
              <p className="font-mono text-xs text-muted-foreground">VIN {v.vin ?? "—"}</p>
            </div>
          ) : <p className="mt-3 text-sm text-muted-foreground">Link a vehicle on the lead to see it here.</p>}
          {trade && (
            <div className="mt-3 rounded-lg border bg-muted/40 p-2 text-xs"><p className="flex items-center gap-1 font-semibold"><Repeat className="size-3" />Trade: {trade.description}</p>
              <p className="text-muted-foreground">Allowance {money(trade.allowance)} · Payoff {money(trade.payoff)} · Equity {money(Number(trade.allowance) - Number(trade.payoff))}</p></div>
          )}
        </div>
        {/* Customer + conversation */}
        <div className="min-w-0 border-b p-4 lg:border-b-0 lg:border-r">
          <p className="font-display text-xl font-bold">{customerName(c)}</p>
          <div className="mt-1 flex flex-wrap gap-2 text-sm">
            {c.phone && <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-primary hover:underline"><Phone className="size-3" />{c.phone}</a>}
            {c.email && <a href={`mailto:${c.email}`} className="flex items-center gap-1 text-primary hover:underline"><Mail className="size-3" />{c.email}</a>}
            {!c.phone && !c.email && <span className="text-muted-foreground">No contact info yet</span>}
          </div>
          <div className="mt-1 flex flex-wrap gap-1"><Badge variant="secondary">{label(c.status)}</Badge><Badge variant="outline">{label(c.source)}</Badge></div>
          <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto rounded-lg border bg-muted/30 p-2" aria-label="Conversation transcript">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">D.A.I.V.E. & customer transcript</p>
            {msgs.map((m) => (
              <p key={m.id} className="text-xs"><span className="font-semibold">{m.kind === "dave" ? "D.A.I.V.E." : m.kind === "customer" ? "Customer" : label(m.kind)}:</span> {m.body}</p>
            ))}
            {!msgs.length && <p className="text-xs text-muted-foreground">No messages recorded yet.</p>}
          </div>
          <div className="mt-2">
            {summary ? <p className="whitespace-pre-wrap rounded-lg bg-primary/5 p-2 text-xs">{summary}</p>
              : <Button size="sm" variant="ghost" disabled={summarizing} onClick={summarize}><Sparkles className="mr-1 size-4" />{summarizing ? "Summarizing…" : "AI summary"}</Button>}
          </div>
        </div>
        {/* Next steps */}
        <div className="min-w-0 space-y-3 p-4">
          <div className="rounded-lg border-l-4 border-primary bg-primary/5 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Next recommended action</p><p className="flex items-start gap-1 text-sm font-medium"><ArrowRight className="mt-0.5 size-4 shrink-0 text-primary" />{next.text}</p></div>
          <div className="rounded-lg border p-3"><HandoffBody dealershipId={dealershipId} customerId={c.id} /></div>
          <details className="rounded-lg border p-3"><summary className="cursor-pointer text-xs font-semibold">D.A.I.V.E. follow-up schedule</summary><div className="mt-2"><LeadFollowUpTimeline dealershipId={dealershipId} customerId={c.id} /></div></details>
          <div className="text-xs">
            <p className="mb-1 font-semibold">Follow-ups & appointments</p>
            {appts.map((a, i) => <p key={i} className="flex items-center gap-1"><CalendarDays className="size-3" />{label(a.kind)} · {fmt(a.starts_at)}</p>)}
            {tasks.slice(0, 3).map((t, i) => <p key={i} className={`flex items-center gap-1 ${new Date(t.due_at).getTime() < now ? "text-destructive" : ""}`}><Clock className="size-3" />{t.title} · {fmt(t.due_at)}</p>)}
            {!appts.length && !tasks.length && <p className="text-muted-foreground">Nothing scheduled.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Input className="min-w-0 flex-1" type="datetime-local" aria-label="Test drive time" value={when} onChange={(e) => setWhen(e.target.value)} />
            <Button size="sm" onClick={scheduleTestDrive}><CalendarPlus className="mr-1 size-4" />Schedule test drive</Button>
          </div>
        </div>
      </div>
    </section>
  );
}
