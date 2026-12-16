import { useT } from "@/lib/i18n";
import { STATUS_KEYS } from "@/lib/i18n/messages";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { toast } from "sonner";
import { Search, Plus, Users, UserPlus, Handshake, Trophy, Eye, List, Columns3, AlarmClock, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { isDealerManager } from "@/lib/team/roles";
import { CHANNELS, LEAD_SOURCES, LEAD_STATUSES, label } from "@/lib/crm/queries";
import { elapsed, leadProgressionQuery, rememberLeadSearch, type LeadActivity, type LeadSearch } from "@/lib/crm/lead-progression";
import { cn } from "@/lib/utils";
import { DeletedLeadsButton } from "@/components/workspace/LeadDelete";
import { canDeleteLeads } from "@/lib/crm/lead-delete";

const sel = "h-10 rounded-md border border-input bg-background px-2 text-sm";
export const STATUS_TONE: Record<string, string> = {
  new: "bg-kpi-blue/12 text-kpi-blue", contacted: "bg-kpi-teal/15 text-kpi-teal", qualified: "bg-kpi-purple/12 text-kpi-purple",
  appointment: "bg-kpi-amber/20 text-kpi-amber", negotiating: "bg-kpi-amber/20 text-kpi-amber", sold: "bg-kpi-green/15 text-kpi-green", lost: "bg-muted text-muted-foreground",
};
const when = (at: string) => new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const GRID = "lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]";

export function LeadsPage({ dealershipId, scope = "d", search = {} }: { dealershipId: string; scope?: "c" | "d"; search?: LeadSearch }) {
  const { user, roles, platformAdmin } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const progression = useQuery(leadProgressionQuery(dealershipId));
  const team = useQuery(teamQuery(dealershipId));
  const [text, setText] = useState(search.q ?? "");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const people = (team.data ?? []).filter((m) => m.active);
  const nameOf = (id: string | null) => { const p = people.find((m) => m.user_id === id)?.profile; return id ? (p?.full_name || p?.email || "Teammate") : "Unassigned"; };
  const listPath = scope === "c" ? "/c/$dealershipId/leads" as const : "/d/$dealershipId/leads" as const;
  const leadPath = scope === "c" ? "/c/$dealershipId/leads/$customerId" as const : "/d/$dealershipId/leads/$customerId" as const;
  const searchKey = JSON.stringify(search);
  useEffect(() => { rememberLeadSearch(`${scope}:${dealershipId}`, search); }, [scope, dealershipId, searchKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setText((v) => (v.trim() === (search.q ?? "").trim() ? v : search.q ?? "")); }, [search.q]);

  /** Filters live in the address bar, so Back, reload and shared links return the same list. */
  function go(patch: { view?: "board" | "table"; stage?: string; q?: string; rep?: string; overdue?: boolean }) {
    const m = { view: search.view ?? "table", stage: search.stage ?? "", q: search.q ?? "", rep: search.rep ?? "", overdue: !!search.overdue, ...patch };
    const next: LeadSearch = {};
    if (m.view === "board") next.view = "board";
    if (m.stage) next.stage = m.stage;
    if (m.q.trim()) next.q = m.q;
    if (m.rep) next.rep = m.rep;
    if (m.overdue) next.overdue = true;
    void navigate({ to: listPath, params: { dealershipId }, search: next, replace: true });
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    setBusy(true);
    const dup = await supabase.rpc("find_customer_duplicate", { _dealership_id: dealershipId, _email: String(f.get("email")).trim(), _phone: String(f.get("phone")).trim() });
    const hit = dup.data?.[0];
    if (hit) { setBusy(false); toast.error(hit.mine ? "This contact is already one of your leads." : hit.visible ? "This contact already exists in the CRM. Search for them instead of adding a duplicate." : "This contact already belongs to another salesperson. Ask a manager to reassign."); return; }
    const { data, error } = await supabase.from("customers").insert({
      dealership_id: dealershipId, created_by: user.id,
      first_name: String(f.get("first")).trim(), last_name: String(f.get("last")).trim() || null,
      phone: String(f.get("phone")).trim() || null, email: String(f.get("email")).trim() || null,
      source: String(f.get("source")), assigned_to: user.id,
      city: String(f.get("city") ?? "").trim() || null, postal_code: String(f.get("postal_code") ?? "").trim() || null,
    }).select("id").single();
    if (!error && data) await supabase.from("conversations").insert({ dealership_id: dealershipId, customer_id: data.id, created_by: user.id, assigned_to: user.id, channel: String(f.get("source")) === "phone" ? "phone" : "in_person" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Lead added with a new conversation.");
    form.reset(); setOpen(false);
    qc.invalidateQueries({ queryKey: ["customers", dealershipId] });
    qc.invalidateQueries({ queryKey: ["conversations", dealershipId] });
  }

  const t = useT();
  const st = (s: string) => (s in STATUS_KEYS ? t(STATUS_KEYS[s]!) : label(s));
  const assistant = label("dave");
  const data = progression.data;
  const all = data?.customers ?? [];
  const act = (id: string) => data?.activity.get(id);
  const vehOf = (id: string | null) => (id ? data?.vehicles.get(id) ?? null : null);
  const fullName = (c: { first_name: string; last_name: string | null }) => `${c.first_name} ${c.last_name ?? ""}`.trim();
  const now = Date.now();
  const canFilterRep = isDealerManager(roles) || platformAdmin;
  const term = (search.q ?? "").trim().toLowerCase();
  const eligible = all.filter((c) => (!search.rep || (search.rep === "unassigned" ? !c.assigned_to : c.assigned_to === search.rep)) &&
    (!search.overdue || !!act(c.id)?.next?.overdue) &&
    (!term || `${c.first_name} ${c.last_name ?? ""} ${c.phone ?? ""} ${c.email ?? ""} ${vehOf(c.vehicle_id) ?? ""}`.toLowerCase().includes(term)));
  const rows = eligible.filter((c) => !search.stage || c.status === search.stage);
  const count = (s: string) => all.filter((c) => c.status === s).length;
  const working = all.filter((c) => ["contacted", "qualified", "appointment", "negotiating"].includes(c.status)).length;
  const board = search.view === "board";
  const selected = preview ? all.find((c) => c.id === preview) ?? null : null;
  const nameLink = (c: (typeof all)[number]) => <Link to={leadPath} params={{ dealershipId, customerId: c.id }} className="block truncate font-semibold text-primary underline-offset-2 hover:underline focus-visible:underline">{fullName(c)}</Link>;
  const nextLine = (a: LeadActivity | undefined) => a?.next
    ? <><span className={cn("block", a.next.overdue && "font-semibold text-destructive")}>{a.next.kind === "task" ? a.next.title : `${label(a.next.title)} appointment`}</span><Sub className={a.next.overdue ? "text-destructive" : ""}>{a.next.overdue ? "Overdue · " : ""}{when(a.next.at)}</Sub></>
    : <Empty>No next step set</Empty>;
  const empty = progression.isLoading ? t("common.loading") : progression.isError ? "Leads could not be loaded. Refresh to try again." : all.length ? "No leads match these filters." : "No leads yet. Add your first one.";

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">Sales · Lead Progression</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold">{t("leads.title")}</h1>
          <p className="text-xs text-muted-foreground">Every status or assignment change is logged. Salespeople see only their own leads.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Views" className="flex rounded-md bg-card p-0.5 ring-1 ring-border">
            <Button type="button" variant="ghost" aria-pressed={!board} onClick={() => go({ view: "table" })} className={cn("min-h-10 px-3 text-xs font-semibold", !board && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground")}><List className="size-4" /> Table</Button>
            <Button type="button" variant="ghost" aria-pressed={board} onClick={() => go({ view: "board" })} className={cn("min-h-10 px-3 text-xs font-semibold", board && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground")}><Columns3 className="size-4" /> Board</Button>
          </div>
          {canDeleteLeads(roles, platformAdmin) && <DeletedLeadsButton dealershipId={dealershipId} nameOf={nameOf} />}
          <Button onClick={() => setOpen(true)} className="min-h-11"><Plus className="size-4" /> {t("leads.add")}</Button>
        </div>
      </header>

      <dl aria-label="Lead tallies" className="crm-desk-tallies grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label={t("leads.total")} value={all.length} icon={Users} bar="bg-kpi-blue" chip="bg-kpi-blue/12 text-kpi-blue" />
        <Metric label={t("status.new")} value={count("new")} icon={UserPlus} bar="bg-kpi-teal" chip="bg-kpi-teal/15 text-kpi-teal" />
        <Metric label="Working" value={working} icon={Handshake} bar="bg-kpi-amber" chip="bg-kpi-amber/20 text-kpi-amber" />
        <Metric label={t("status.sold")} value={count("sold")} icon={Trophy} bar="bg-kpi-green" chip="bg-kpi-green/15 text-kpi-green" />
      </dl>

      <div role="group" aria-label="Pipeline stages" className="flex flex-wrap gap-1">
        {[["", `${t("leads.all")} ${eligible.length}`], ...LEAD_STATUSES.map((s) => [s, `${st(s)} ${eligible.filter((c) => c.status === s).length}`])].map(([k, l]) => (
          <Button variant="ghost" key={k} type="button" aria-pressed={(search.stage ?? "") === k} onClick={() => go({ stage: k ?? "" })} className={cn("crm-desk-control min-h-10 rounded-full px-3 text-xs font-semibold", (search.stage ?? "") === k ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground")}>{l}</Button>
        ))}
      </div>

      <section aria-label="Dealership leads" className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <div className="relative min-w-56 flex-1"><Search className="absolute start-3 top-3 size-4 text-muted-foreground" />
            <Input type="search" className="h-10 ps-9" placeholder={t("leads.search")} value={text} onChange={(e) => { setText(e.target.value); go({ q: e.target.value }); }} aria-label="Search leads" /></div>
          {canFilterRep && <select aria-label="Filter by salesperson" value={search.rep ?? ""} onChange={(e) => go({ rep: e.target.value })} className={sel}>
            <option value="">All salespeople</option><option value="unassigned">Unassigned</option>
            {people.map((m) => <option key={m.id} value={m.user_id}>{nameOf(m.user_id)}</option>)}
          </select>}
          <Button type="button" variant="ghost" aria-pressed={!!search.overdue} onClick={() => go({ overdue: !search.overdue })} className={cn("crm-desk-control min-h-10 rounded-md px-3 text-xs font-semibold", search.overdue ? "bg-destructive text-destructive-foreground hover:bg-destructive hover:text-destructive-foreground" : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground")}><AlarmClock className="size-4" /> Overdue only</Button>
        </div>

        {!rows.length ? <p className="p-8 text-center text-sm text-muted-foreground">{empty}</p> : board ? (
          <div className="flex gap-3 overflow-x-auto p-3">
            {(search.stage ? [search.stage] : [...LEAD_STATUSES]).map((s) => {
              const inStage = rows.filter((c) => c.status === s);
              return (
                <section key={s} aria-label={`${st(s)} stage`} className="w-64 shrink-0 rounded-lg bg-muted/40 p-2">
                  <h2 className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wide"><span className={cn("rounded-full px-2.5 py-0.5", STATUS_TONE[s])}>{st(s)}</span><span className="text-muted-foreground">{inStage.length}</span></h2>
                  <ul className="mt-2 space-y-2">
                    {inStage.map((c) => (
                      <li key={c.id} className="rounded-md border bg-card p-3 text-sm shadow-xs">
                        {nameLink(c)}
                        <Sub>{vehOf(c.vehicle_id) ?? "No vehicle selected"} · {nameOf(c.assigned_to)}</Sub>
                        <div className="mt-2 text-xs">{nextLine(act(c.id))}</div>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(c.id)} aria-label={`Quick preview: ${fullName(c)}`} className="mt-1 min-h-9 px-2 text-xs text-muted-foreground"><Eye className="size-4" /> Preview</Button>
                      </li>
                    ))}
                  </ul>
                  {!inStage.length && <p className="p-2 text-xs text-muted-foreground">No leads in this stage.</p>}
                </section>
              );
            })}
          </div>
        ) : (
          <>
            <div className={cn("hidden gap-3 border-b bg-muted/40 px-4 py-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground lg:grid", GRID)}>
              <span>Customer / Vehicle</span><span>Stage</span><span>Last customer activity</span><span>Last {assistant} chat</span><span>Last staff contact</span><span>Next step</span><span className="w-9" />
            </div>
            <ul className="divide-y">
              {rows.map((c) => {
                const a = act(c.id);
                return (
                  <li key={c.id} className={cn("grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3 lg:items-start", GRID)}>
                    <div className="col-span-2 flex min-w-0 items-start gap-3 lg:col-span-1">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-extrabold text-primary" aria-hidden>{fullName(c).replace(/\[[^\]]*\]/g, "").trim().split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase()}</span>
                      <span className="min-w-0">{nameLink(c)}<Sub>{vehOf(c.vehicle_id) ?? "No vehicle selected"}</Sub><Sub>{nameOf(c.assigned_to)}</Sub></span>
                    </div>
                    <Cell k="Stage"><span className={cn("inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold", STATUS_TONE[c.status])}>{st(c.status)}</span><Sub>{a?.stageSince ? `${elapsed(a.stageSince, now)} in stage` : "Time in stage not recorded"}</Sub></Cell>
                    <Cell k="Last customer activity">{a?.lastCustomer ? <>{when(a.lastCustomer.at)}<Sub>{CHANNELS[a.lastCustomer.channel] ?? label(a.lastCustomer.channel)}</Sub></> : <Empty>None recorded</Empty>}</Cell>
                    <Cell k={`Last ${assistant} chat`}>{a?.lastAssistant ? when(a.lastAssistant) : <Empty>No chat yet</Empty>}</Cell>
                    <Cell k="Last staff contact">{a?.lastStaff ? <>{when(a.lastStaff.at)}<Sub>{CHANNELS[a.lastStaff.channel] ?? label(a.lastStaff.channel)}</Sub></> : <Empty>No contact logged</Empty>}</Cell>
                    <Cell k="Next step">{nextLine(a)}</Cell>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(c.id)} aria-label={`Quick preview: ${fullName(c)}`} className="col-span-2 min-h-9 justify-self-start px-2 text-xs text-muted-foreground lg:col-span-1"><Eye className="size-4" /><span className="lg:sr-only">Preview</span></Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <Sheet open={!!selected} onOpenChange={(o) => { if (!o) setPreview(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {selected && (() => {
            const a = act(selected.id);
            return (
              <>
                <SheetHeader>
                  <SheetTitle className="font-display text-xl">{fullName(selected)}</SheetTitle>
                  <SheetDescription>{vehOf(selected.vehicle_id) ?? "No vehicle selected"} · Assigned to {nameOf(selected.assigned_to)}</SheetDescription>
                </SheetHeader>
                <div className="mt-4 space-y-4 text-sm">
                  <div><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Current stage</p><p className="font-semibold">{st(selected.status)}{a?.stageSince ? ` · ${elapsed(a.stageSince, now)}` : ""}</p></div>
                  <div className={cn("rounded-md border p-3", a?.next?.overdue ? "border-destructive/50 bg-destructive/5" : "border-primary/40 bg-primary/5")}>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{a?.next?.overdue ? "Overdue follow-up" : "Next step"}</p>{nextLine(a)}
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold">Activity timeline</h3>
                    <ul className="mt-2 space-y-3 border-s ps-4">
                      <li><p className="font-semibold">Customer activity</p><Sub>{a?.lastCustomer ? `${when(a.lastCustomer.at)} · ${CHANNELS[a.lastCustomer.channel] ?? label(a.lastCustomer.channel)}` : "None recorded"}</Sub></li>
                      <li><p className="font-semibold">{assistant} conversation</p><Sub>{a?.lastAssistant ? when(a.lastAssistant) : "No chat yet"}</Sub></li>
                      <li><p className="font-semibold">Salesperson contact</p><Sub>{a?.lastStaff ? `${when(a.lastStaff.at)} · ${CHANNELS[a.lastStaff.channel] ?? label(a.lastStaff.channel)}` : "No contact logged"}</Sub></li>
                      <li><p className="font-semibold">Stage</p><Sub>{st(selected.status)} · {a?.stageSince ? `${elapsed(a.stageSince, now)} in stage` : "time in stage not recorded"}</Sub></li>
                    </ul>
                  </div>
                  <Button asChild className="min-h-11 w-full"><Link to={leadPath} params={{ dealershipId, customerId: selected.id }}>Open full lead record <ArrowRight className="size-4 rtl:rotate-180" /></Link></Button>
                </div>
              </>
            );
          })()}
        </SheetContent>
      </Sheet>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add lead</DialogTitle></DialogHeader>
          <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="first">First name</Label><Input id="first" name="first" required maxLength={80} /></div>
            <div className="space-y-1"><Label htmlFor="last">Last name</Label><Input id="last" name="last" maxLength={80} /></div>
            <div className="space-y-1"><Label htmlFor="phone">Phone</Label><Input id="phone" name="phone" maxLength={40} /></div>
            <div className="space-y-1"><Label htmlFor="lemail">Email</Label><Input id="lemail" name="email" type="email" maxLength={200} /></div>
            <div className="space-y-1"><Label htmlFor="lcity">City (optional)</Label><Input id="lcity" name="city" maxLength={80} /></div>
            <div className="space-y-1"><Label htmlFor="lzip">ZIP (optional)</Label><Input id="lzip" name="postal_code" maxLength={10} inputMode="numeric" /></div>
            <p className="text-xs text-muted-foreground sm:col-span-2">Only add a city or ZIP the customer shared. It places them on the area map; street addresses aren't stored.</p>
            <div className="space-y-1 sm:col-span-2"><Label htmlFor="source">Source</Label>
              <select id="source" name="source" className={`${sel} w-full`}>{LEAD_SOURCES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></div>
            <Button type="submit" disabled={busy} className="min-h-11 sm:col-span-2">Add lead</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Metric({ label: l, value, icon: Icon, bar, chip }: { label: string; value: number; icon: ComponentType<{ className?: string }>; bar: string; chip: string }) {
  return (
    <div className="crm-desk-tally relative flex items-center gap-3 overflow-hidden rounded-xl border bg-card p-4 pt-5 shadow-sm">
      <span className={cn("crm-tally-bar absolute inset-x-0 top-0 h-1", bar)} aria-hidden />
      <span className={cn("crm-tally-icon grid size-11 shrink-0 place-items-center rounded-xl", chip)}><Icon className="size-5" /></span>
      <div><dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{l}</dt><dd className="text-xl font-extrabold">{value}</dd></div>
    </div>
  );
}

function Sub({ children, className }: { children: ReactNode; className?: string }) { return <span className={cn("block truncate text-xs text-muted-foreground", className)}>{children}</span>; }
function Empty({ children }: { children: ReactNode }) { return <span className="text-muted-foreground">{children}</span>; }
function Cell({ k, children }: { k: string; children: ReactNode }) {
  return <div className="min-w-0 text-sm"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground lg:hidden">{k}</p>{children}</div>;
}
