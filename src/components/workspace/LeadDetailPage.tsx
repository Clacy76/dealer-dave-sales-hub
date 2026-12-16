import { useT } from "@/lib/i18n";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Phone, Mail, ChevronDown, ChevronRight, Car, ImageOff, MessageSquare, CalendarDays, Bot, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { signedPhotoUrls } from "@/lib/inventory/queries";
import { LEAD_STATUSES, label, customerName } from "@/lib/crm/queries";
import { milestones, progress, nextStep, type NextStep } from "@/lib/crm/lead-detail";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { HandoffControls } from "@/components/crm/HandoffControls";
import { AskAssistantButton } from "@/components/assistant/AssistantDock";
import { Hs36GiftButton } from "@/components/hs36/Hs36Gift";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import showroom from "@/assets/showroom-hero.jpg";
import { STATUS_TONE } from "@/components/workspace/LeadsPage";
import { latestInquiryVehicle } from "@/lib/crm/inquiry-context";
import { canDeskDeals } from "@/lib/workspace-access";
import { lastLeadSearch } from "@/lib/crm/lead-progression";
import { DeleteLeadButton } from "@/components/workspace/LeadDelete";
import { canDeleteLeads } from "@/lib/crm/lead-delete";
import { LeadHistory, LeadNotes, LeadSchedule, LeadTranscripts } from "@/components/workspace/LeadRecord";

const sel = "h-10 rounded-md border border-input bg-background px-2 text-sm";

export function LeadDetailPage({ dealershipId, customerId, scope = "d" }: { dealershipId: string; customerId: string; scope?: "c" | "d" }) {
  const { user, roles, platformAdmin } = useWorkspace(dealershipId);
  const navigate = useNavigate();
  const desk = canDeskDeals(roles);
  const qc = useQueryClient();
  const team = useQuery(teamQuery(dealershipId));
  const q = useQuery({
    queryKey: ["lead-detail", customerId, desk],
    queryFn: async () => {
      const c = await supabase.from("customers").select("*").eq("id", customerId).eq("dealership_id", dealershipId).maybeSingle();
      if (c.error) throw c.error;
      if (!c.data) return null;
      const inquiryVehicle = await latestInquiryVehicle(dealershipId, customerId, c.data.vehicle_id);
      const [convs, appts, deals, dave] = await Promise.all([
        supabase.from("conversations").select("id, channel, handler, handoff_status, handoff_claimed_by, handoff_ack_at, handoff_reason, last_message_at").eq("customer_id", customerId).order("last_message_at", { ascending: false }),
        supabase.from("appointments").select("id, kind, starts_at, status").eq("customer_id", customerId).order("starts_at"),
        desk ? supabase.from("deals").select("id, status, updated_at").eq("customer_id", customerId).order("updated_at", { ascending: false }) : { data: [], error: null },
        supabase.from("dave_sessions").select("stage, facts, next_action, language, updated_at").eq("customer_id", customerId).order("updated_at", { ascending: false }).limit(1),
      ]);
      const convIds = (convs.data ?? []).map((x) => x.id); const dealIds = (deals.data ?? []).map((x) => x.id);
      const [msgs, trades, docs, veh, photo] = await Promise.all([
        convIds.length ? supabase.from("conversation_messages").select("id, kind, body, created_at").in("conversation_id", convIds).order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: [] }),
        dealIds.length ? supabase.from("deal_trades").select("description, mileage").in("deal_id", dealIds) : Promise.resolve({ data: [] }),
        dealIds.length ? supabase.from("deal_documents").select("title, status, sandbox").in("deal_id", dealIds) : Promise.resolve({ data: [] }),
        inquiryVehicle ? supabase.from("vehicles").select("id, year, make, model, trim_level, stock_number, vin, status").eq("dealership_id", dealershipId).eq("id", inquiryVehicle).maybeSingle() : Promise.resolve({ data: null }),
        inquiryVehicle ? supabase.from("vehicle_photos").select("storage_path, caption").eq("dealership_id", dealershipId).eq("vehicle_id", inquiryVehicle).order("approved", { ascending: false }).order("position").limit(1) : Promise.resolve({ data: [] }),
      ]);
      const p = (photo.data ?? [])[0] ?? null;
      const urls = p ? await signedPhotoUrls([p.storage_path]) : {};
      return { c: c.data, convs: convs.data ?? [], appts: appts.data ?? [], deals: deals.data ?? [], dave: (dave.data ?? [])[0] ?? null,
        msgs: (msgs.data ?? []).reverse(), trades: trades.data ?? [], docs: docs.data ?? [], veh: veh.data, photoUrl: p ? urls[p.storage_path] ?? null : null, synthetic: !!p?.caption?.startsWith("SYNTHETIC SAMPLE") };
    },
  });
  const [mapOpen, setMapOpen] = useState(false);
  const people = (team.data ?? []).filter((m) => m.active);
  const nameOf = (id: string | null) => { const p = people.find((m) => m.user_id === id)?.profile; return id ? (p?.full_name || p?.email || "Teammate") : "Unassigned"; };

  async function update(patch: { status?: string; assigned_to?: string | null }) {
    const { error } = await supabase.from("customers").update({ ...patch, ...(patch.status === "sold" ? { updated_at: new Date().toISOString() } : {}) }).eq("dealership_id", dealershipId).eq("id", customerId).select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success("Saved. Change recorded in the activity log.");
    qc.invalidateQueries({ queryKey: ["lead-detail", customerId] }); qc.invalidateQueries({ queryKey: ["customers", dealershipId] });
    qc.invalidateQueries({ queryKey: ["sales-tower", dealershipId] }); qc.invalidateQueries({ queryKey: ["tower-salesperson-profile", dealershipId] });
  }

  const t = useT();
  const back = <Link to={scope === "c" ? "/c/$dealershipId/leads" : "/d/$dealershipId/leads"} params={{ dealershipId }} search={lastLeadSearch(`${scope}:${dealershipId}`)} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft className="size-4 rtl:rotate-180" />{t("leads.back")}</Link>;
  if (q.isLoading) return <div className="mx-auto max-w-[1400px]">{back}<p role="status" className="text-muted-foreground">Loading…</p></div>;
  if (!q.data) return <div className="mx-auto max-w-[1400px]">{back}<p className="text-muted-foreground">This lead wasn't found, or you don't have access to it.</p></div>;
  const { c, convs, appts, deals, dave, msgs, trades, docs, veh, photoUrl, synthetic } = q.data;
  const now = Date.now();
  const upcoming = appts.find((a) => a.status === "scheduled" && new Date(a.starts_at).getTime() >= now) ?? null;
  const h = convs.find((x) => x.handoff_status === "requested") ? "requested" as const : convs.find((x) => x.handoff_status === "claimed" && x.handoff_claimed_by === user.id && !x.handoff_ack_at) ? "claimed_by_me_unacked" as const : null;
  const deal = deals[0] ?? null;
  const facts = { status: c.status, hasContact: !!(c.phone || c.email), hasVehicle: !!veh, hasConversation: msgs.length > 0, handoff: h,
    nextAppointmentAt: upcoming?.starts_at ?? null, hadAppointment: appts.some((a) => a.status === "completed" || new Date(a.starts_at).getTime() < now), dealStatus: deal?.status ?? null, paperworkSigned: docs.some((d) => d.status === "signed" && !d.sandbox) };
  const ms = milestones(facts); const pct = progress(ms); const next = nextStep(facts, now);
  const title = veh ? [veh.year, veh.make, veh.model, veh.trim_level].filter(Boolean).join(" ") : "No vehicle selected";
  const tr = ((dave?.facts ?? {}) as Record<string, unknown>)["trade"] as Record<string, unknown> | undefined;
  const daveTrade = tr ? [tr["year"], tr["make"], tr["model"]].filter(Boolean).join(" ") + (tr["mileage"] ? ` · ${String(tr["mileage"])} mi` : "") : "";
  const daveFacts = Object.entries((dave?.facts ?? {}) as Record<string, unknown>).filter(([, v]) => v !== null && v !== "" && typeof v !== "object");

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 pb-20">
      {back}
      <section className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{c.inquiry_source||label(c.source)}{c.qr_placement?` · ${c.qr_placement}`:''}{c.qr_campaign?` · ${c.qr_campaign}`:''} · added {new Date(c.created_at).toLocaleDateString()} · {c.contact_consent_at ? "contact consent given" : "no contact consent recorded"}{c.preferred_language ? ` · prefers ${c.preferred_language}` : ""}</p>
            <h1 className="font-display text-2xl font-extrabold">{customerName(c)}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {c.phone && <a href={`tel:${c.phone}`} className="inline-flex min-h-9 items-center gap-1 font-medium text-primary hover:underline"><Phone className="size-4" />{c.phone}</a>}
              {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-9 items-center gap-1 font-medium text-primary hover:underline"><Mail className="size-4" />{c.email}</a>}
              {!c.phone && !c.email && <span className="text-muted-foreground">No phone or email yet</span>}
              <AreaEditor id={c.id} city={c.city} zip={c.postal_code} onSaved={() => qc.invalidateQueries()} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Lead status" value={c.status} onChange={(e) => update({ status: e.target.value })} className={sel}>{LEAD_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
            <select aria-label="Salesperson" value={c.assigned_to ?? ""} onChange={(e) => update({ assigned_to: e.target.value || null })} className={sel}>
              <option value="">Unassigned</option>{people.map((m) => <option key={m.id} value={m.user_id}>{nameOf(m.user_id)}</option>)}</select>
            <HandoffControls dealershipId={dealershipId} customerId={c.id} />
            <AskAssistantButton focus={{ type: "lead", id: c.id, label: customerName(c) }} />
            {c.status === "sold" && <Hs36GiftButton dealershipId={dealershipId} customerId={c.id} dealId={deal?.id ?? null} size="sm" />}
            {canDeleteLeads(roles, platformAdmin) && <DeleteLeadButton dealershipId={dealershipId} customerId={c.id} name={customerName(c)} onDeleted={() => void navigate({ to: scope === "c" ? "/c/$dealershipId/leads" : "/d/$dealershipId/leads", params: { dealershipId }, search: lastLeadSearch(`${scope}:${dealershipId}`) })} />}
          </div>
        </div>
        <div className={cn("mt-4 flex flex-wrap items-center gap-3 rounded-md border p-3", next?.urgent ? "border-destructive/50 bg-destructive/5" : "border-primary/40 bg-primary/5")}>
          <div className="min-w-0 flex-1"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Next action</p><p className="font-semibold">{next ? next.label : c.status === "sold" ? "Sold — consider a HarborShield gift" : "No next action for a lost lead"}</p></div>
          {next && <NextButton step={next} dealershipId={dealershipId} dealId={deal?.id ?? null} conversationId={convs[0]?.id ?? null} scope={scope} />}
        </div>
      </section>

      <section className="rounded-xl border bg-card p-4 shadow-sm">
        <button type="button" className="flex min-h-9 w-full items-center justify-between gap-2" onClick={() => setMapOpen((o) => !o)} aria-expanded={mapOpen}>
          <span className="font-display text-sm font-bold">Road to the sale · {pct}% complete</span><ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", mapOpen && "rotate-180")} />
        </button>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>
        {mapOpen && <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {ms.map((m) => <li key={m.id} className={cn("rounded-md border p-2 text-xs", m.done ? "border-primary/40 bg-primary/5" : "")}><p className="flex items-center gap-1 font-semibold">{m.done && <Check className="size-3 text-primary" />}{m.label}</p><p className="text-muted-foreground">{m.done ? "Done" : "Not yet"}</p></li>)}
        </ol>}
      </section>

      <PanelPrefsProvider userId={user.id}>
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr] lg:items-start">
          <div className="space-y-4">
            <section aria-labelledby="veh-h" className="overflow-hidden rounded-xl border bg-card shadow-sm">
              <div className="relative aspect-[16/9] bg-muted lg:aspect-auto lg:h-80">
                {photoUrl ? <img src={photoUrl} alt={title} className="size-full object-cover" /> : <img src={showroom} alt="" className="size-full object-cover opacity-60 grayscale-[40%]" />}
                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-card/90 via-card/50 to-transparent" aria-hidden />
                <div className="absolute inset-x-4 top-3 flex flex-wrap items-start justify-between gap-2">
                  <div><p className="text-[11px] font-bold uppercase tracking-widest text-primary">Interested in</p><h2 id="veh-h" className="font-display text-xl font-extrabold">{title}</h2>
                    {veh && <p className="text-xs font-semibold text-foreground/80">{[veh.stock_number && `Stock ${veh.stock_number}`, veh.vin && `VIN …${veh.vin.slice(-6)}`, veh.status?.replace(/_/g, " ")].filter(Boolean).join(" · ")}</p>}</div>
                  {!photoUrl && <span className="inline-flex items-center gap-1 rounded-full border bg-card/85 px-3 py-1 text-[11px] text-muted-foreground shadow-sm"><ImageOff className="size-3.5" />{veh ? "No photo yet · showroom image" : "No vehicle selected · showroom image"}</span>}
                  {synthetic && <span className="rounded-full border bg-card/85 px-3 py-1 text-[11px] font-medium shadow-sm">Synthetic sample photo</span>}
                </div>
                {veh && <Button asChild size="sm" variant="outline" className="absolute bottom-3 right-3 min-h-11 bg-card/90"><Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: veh.id }}><Car className="size-4" /> View vehicle</Link></Button>}
              </div>
            </section>
            <CollapsiblePanel id="lead-conversation" title="Conversation" icon={<MessageSquare className="size-4" />} tone="blue" defaultOpen={false}
              summary={msgs.length ? `Latest ${msgs.length} messages · ${new Date(msgs[msgs.length - 1]!.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "No messages yet"}>
              <ul className="max-h-80 space-y-2 overflow-y-auto">
                {msgs.map((m) => <li key={m.id} className={cn("rounded-lg px-3 py-2 text-sm", m.kind === "customer" ? "bg-muted/50" : "bg-primary/5")}><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{label(m.kind)} · {new Date(m.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p><p className="whitespace-pre-wrap">{m.body}</p></li>)}
              </ul>
              <Link to={scope === "c" ? "/c/$dealershipId/conversations" : "/d/$dealershipId/conversations"} params={{ dealershipId }} search={convs[0] ? { conversation: convs[0].id } : {}} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">Open conversations <ChevronRight className="size-4" /></Link>
            </CollapsiblePanel>
            <LeadNotes dealershipId={dealershipId} customerId={c.id} nameOf={nameOf} userId={user.id} assignee={c.assigned_to} />
            <LeadTranscripts dealershipId={dealershipId} customerId={c.id} nameOf={nameOf} />
          </div>

          <div className="space-y-4">
            <section className="overflow-hidden rounded-xl border bg-card text-sm shadow-sm">
              <div data-crm-surface="header" className="flex items-center gap-2 border-b bg-kpi-purple/8 px-4 py-3"><span data-crm-surface="icon" className="grid size-7 place-items-center rounded-lg bg-kpi-purple/15 text-kpi-purple"><CalendarDays className="size-4" /></span><h2 className="font-display text-sm font-bold">Visit &amp; deal</h2></div>
              <div className="space-y-2 p-3">
                <Box k="Salesperson">{nameOf(c.assigned_to)}</Box>
                <Box k="Next appointment">{upcoming ? `${label(upcoming.kind)} · ${new Date(upcoming.starts_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "None booked"}</Box>
                <Box k="Trade-in">{trades.length ? trades.map((t) => `${t.description}${t.mileage ? ` · ${t.mileage.toLocaleString()} mi` : ""}`).join("; ") : daveTrade ? `${daveTrade} (told D.A.I.V.E., unverified)` : "None recorded"}</Box>
                {desk && <Box k="Deal">{deal ? <Link to="/d/$dealershipId/deals/$dealId" params={{ dealershipId, dealId: deal.id }} className="font-semibold text-primary hover:underline">{label(deal.status)} · open deal</Link> : "No deal yet"}</Box>}
                {desk && <Box k="Paperwork">{docs.length ? docs.map((d) => `${d.title}: ${label(d.status)}${d.sandbox ? " (TEST)" : ""}`).join(" · ") : "None started"}</Box>}
              </div>
            </section>
            <LeadSchedule dealershipId={dealershipId} customerId={c.id} nameOf={nameOf} />
            <LeadHistory dealershipId={dealershipId} customerId={c.id} nameOf={nameOf} createdAt={c.created_at} source={c.source} />
            <CollapsiblePanel id="lead-dave" title={t("leads.facts")} icon={<Bot className="size-4" />} tone="teal" defaultOpen={false} summary={dave ? `Stage: ${label(dave.stage)}` : "No D.A.I.V.E. chat for this customer"}>
              {dave ? <dl className="grid gap-2 text-sm">
                {daveFacts.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label(k)}</dt><dd className="text-right font-medium">{String(v)}</dd></div>)}
                {!daveFacts.length && <p className="text-muted-foreground">No facts captured yet.</p>}
                {dave.next_action && <p className="mt-1 rounded-md bg-muted/50 p-2 text-xs">D.A.I.V.E. suggests: {dave.next_action}</p>}
                <p className="text-[11px] text-muted-foreground">Customer-stated, not verified. Confirm important details in person.</p>
              </dl> : <p className="text-sm text-muted-foreground">D.A.I.V.E. hasn't chatted with this customer.</p>}
            </CollapsiblePanel>
          </div>
        </div>
      </PanelPrefsProvider>
    </div>
  );
}

function Box({ k, children }: { k: string; children: React.ReactNode }) {
  return <div data-crm-surface="inset" className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{k}</p><div className="mt-0.5 font-semibold">{children}</div></div>;
}

function NextButton({ step, dealershipId, dealId, conversationId, scope }: { step: NextStep; dealershipId: string; dealId: string | null; conversationId?: string | null; scope: "c" | "d" }) {
  const cls = "min-h-11";
  const v = step.urgent ? "destructive" as const : "default" as const;
  if (step.id === "claim" || step.id === "ack") return <Button asChild variant={v} className={cls}><Link to="/c/$dealershipId/handoffs" params={{ dealershipId }}>Open handoff <ChevronRight className="size-4" /></Link></Button>;
  if (step.id === "vehicle") return <Button asChild className={cls}><Link to="/c/$dealershipId/inventory" params={{ dealershipId }}>Browse inventory <ChevronRight className="size-4" /></Link></Button>;
  if (step.id === "deal" && dealId) return <Button asChild className={cls}><Link to="/d/$dealershipId/deals/$dealId" params={{ dealershipId, dealId }}>Open deal <ChevronRight className="size-4" /></Link></Button>;
  if (step.id === "appt" || step.id === "book") return <Button asChild className={cls}><Link to={scope === "c" ? "/c/$dealershipId/calendar" : "/c/$dealershipId/workspace"} params={{ dealershipId }}>Appointments <ChevronRight className="size-4" /></Link></Button>;
  return <Button asChild className={cls}><Link to={scope === "c" ? "/c/$dealershipId/conversations" : "/d/$dealershipId/conversations"} params={{ dealershipId }} search={conversationId ? { conversation: conversationId } : {}}>Open conversation <ChevronRight className="size-4" /></Link></Button>;
}

function AreaEditor({ id, city, zip, onSaved }: { id: string; city: string | null; zip: string | null; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!edit) return <button type="button" onClick={() => setEdit(true)} className="inline-flex min-h-9 items-center gap-1 text-muted-foreground hover:text-foreground">{city || zip ? [city, zip].filter(Boolean).join(" ") : "Add area (city/ZIP)"}</button>;
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true);
      const { error } = await supabase.from("customers").update({ city: String(f.get("city")).trim() || null, postal_code: String(f.get("zip")).trim() || null }).eq("id", id);
      setBusy(false); if (error) { toast.error(error.message); return; } toast.success("Area saved."); setEdit(false); onSaved();
    }}>
      <Input name="city" aria-label="City" placeholder="City" defaultValue={city ?? ""} maxLength={80} className="h-9 w-36" />
      <Input name="zip" aria-label="ZIP" placeholder="ZIP" defaultValue={zip ?? ""} maxLength={10} className="h-9 w-24" />
      <Button type="submit" size="sm" disabled={busy}>Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(false)}>Cancel</Button>
      <span className="w-full text-xs text-muted-foreground">Only what the customer shared. Used for the area map; no street address.</span>
    </form>
  );
}
