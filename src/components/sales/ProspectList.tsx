import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Phone, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STAGES, stageLabel, followUpBucket, fmtInTz, telHref } from "@/lib/sales/sales";
import { staffName, type SalesCtx } from "./SalesShell";
import { DealershipFinder } from "./DealershipFinder";
import { companyTypeLabel } from "@/lib/sales/directory";
import { PartnerFinder } from "./PartnerFinder";
import { useSalesListSession, type SalesListSearch } from "@/lib/sales/list-session";

export const selectCls = "h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground";

export function ProspectList({ ctx, listSearch = {}, onSearchChange }: { ctx: SalesCtx; listSearch?: SalesListSearch; onSearchChange?: (search: SalesListSearch) => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const session = useSalesListSession(ctx.userId, ctx.role);
  const view = listSearch.view === "find" || listSearch.view === "leads" || listSearch.view === "partners" ? listSearch.view : session.state.view;
  const q = listSearch.q ?? session.state.q; const stage = listSearch.stage ?? session.state.stage; const rep = listSearch.rep ?? session.state.rep;
  const change = (patch: Partial<Pick<typeof session.state, "view" | "q" | "stage" | "rep">>) => {
    const next = { view, q, stage, rep, ...patch };
    session.set(next); onSearchChange?.(next);
  };
  const setView = (view: "leads" | "find" | "partners") => change({ view });
  const setQ = (q: string) => change({ q }); const setStage = (stage: string) => change({ stage }); const setRep = (rep: string) => change({ rep });
  const [adding, setAdding] = useState(false);
  const prospects = useQuery({ queryKey: ["diq-sales-prospects"], queryFn: async () => {
    const r = await supabase.from("diq_sales_prospects").select("*").order("next_follow_up_at", { ascending: true, nullsFirst: false }).limit(1000);
    if (r.error) throw r.error; return r.data; } });
  const appts = useQuery({ queryKey: ["diq-sales-appts-upcoming"], queryFn: async () => {
    const r = await supabase.from("diq_sales_appointments").select("id,prospect_id,kind,starts_at,timezone,rep_id").eq("status", "scheduled").gte("starts_at", new Date().toISOString()).order("starts_at").limit(10);
    if (r.error) throw r.error; return r.data; } });
  const rows = useMemo(() => (prospects.data ?? []).filter((p) => {
    const s = q.trim().toLowerCase();
    return (!stage || p.stage === stage) && (!rep || (rep === "none" ? !p.assigned_rep : p.assigned_rep === rep)) &&
      (!s || [p.store_name, p.group_name, p.city, p.state, p.address_line, p.contact_name, p.email, p.phone].some((v) => v?.toLowerCase().includes(s)));
  }), [prospects.data, q, stage, rep]);
  const open = (prospects.data ?? []).filter((p) => p.stage !== "won" && p.stage !== "lost");
  const overdue = open.filter((p) => followUpBucket(p.next_follow_up_at) === "overdue");
  const today = open.filter((p) => followUpBucket(p.next_follow_up_at) === "today");
  const byId = new Map((prospects.data ?? []).map((p) => [p.id, p]));
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const leadLabel = ctx.role === "manager" ? "Team Leads" : "My Leads";

  const openRow = (id: string) => navigate({ to: "/sales/prospects/$prospectId", params: { prospectId: id } });

  return <>
    <div role="tablist" aria-label="Sales prospect views" className="mb-6 grid grid-cols-1 gap-2 rounded-lg border bg-muted/40 p-1.5 sm:max-w-3xl sm:grid-cols-3">
      <button role="tab" aria-selected={view === "leads"} onClick={() => setView("leads")} className={`min-h-11 rounded-md px-3 text-sm font-semibold ${view === "leads" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>{leadLabel}</button>
      <button role="tab" aria-selected={view === "find"} onClick={() => setView("find")} className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold ${view === "find" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"}`}><Search className="size-4" />Find Dealerships</button>
      <button role="tab" aria-selected={view === "partners"} onClick={() => setView("partners")} className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold ${view === "partners" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"}`}><Building2 className="size-4" />Find Partners</button>
    </div>

    {view === "partners" ? <>
      <PageHeader eyebrow="Partner directory" title="Find Partners" description="CRM, DMS, finance, warranty and other companies that sell to dealerships." />
      <PartnerFinder ctx={ctx} />
    </> : view === "find" ? <>
      <PageHeader eyebrow="New business directory" title="Find Dealerships" description="Find a real rooftop, add it to your leads, and start calling." action={<Button variant="outline" onClick={() => setAdding(true)}><Plus className="mr-1 h-4 w-4" />Add manually</Button>} />
      <DealershipFinder userId={ctx.userId} role={ctx.role} />
    </> : <>
      <PageHeader eyebrow="Internal" title={leadLabel} description={ctx.role === "manager" ? "All team prospects. Assign reps from each prospect." : "Your prospects and follow-ups."}
        action={<Button onClick={() => setAdding(true)}><Plus className="mr-1 h-4 w-4" />Add Dealership</Button>} />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <FollowList title={`Overdue (${overdue.length})`} items={overdue} tone="text-destructive" tz={tz} />
        <FollowList title={`Due today (${today.length})`} items={today} tone="text-primary" tz={tz} />
        <section className="rounded-lg border bg-card p-4"><h2 className="mb-2 font-semibold">Upcoming appointments</h2>
          {(appts.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Nothing scheduled.</p> :
            <ul className="space-y-1 text-sm">{appts.data!.map((a) => <li key={a.id}><Link to="/sales/prospects/$prospectId" params={{ prospectId: a.prospect_id }} className="hover:underline"><b className="capitalize">{a.kind}</b> · {byId.get(a.prospect_id)?.store_name ?? "Prospect"}</Link><div className="text-xs text-muted-foreground">{fmtInTz(a.starts_at, a.timezone)}</div></li>)}</ul>}
        </section>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Search store, group, city, contact…" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Search ${leadLabel}`} />
        <select className={selectCls} value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage filter"><option value="">All stages</option>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        {ctx.role === "manager" && <select className={selectCls} value={rep} onChange={(e) => setRep(e.target.value)} aria-label="Rep filter"><option value="">All reps</option><option value="none">Unassigned</option>{ctx.staff.map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select>}
      </div>
      {prospects.isError ? <p className="text-destructive">Could not load prospects: {(prospects.error as Error).message}</p> :
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm"><thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr>
          <th className="p-2">Store / group</th><th className="p-2">Location</th><th className="p-2">Contact</th><th className="p-2">Rep</th><th className="p-2">Stage</th><th className="p-2">Next follow-up</th><th className="p-2">Actions</th></tr></thead>
          <tbody>{rows.map((p) => { const b = followUpBucket(p.next_follow_up_at); return <tr key={p.id} tabIndex={0} aria-label={`Open ${p.store_name}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("a,button")) openRow(p.id); }} onKeyDown={(e) => { if (e.key === "Enter") openRow(p.id); }} className="cursor-pointer border-t align-top outline-none transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <td className="p-2"><Link to="/sales/prospects/$prospectId" params={{ prospectId: p.id }} className="font-medium text-primary hover:underline">{p.store_name}</Link>{p.company_type !== "dealership" && <div className="text-xs text-muted-foreground">{companyTypeLabel(p.company_type)}</div>}{p.group_name && <div className="text-xs text-muted-foreground">{p.group_name}</div>}</td>
            <td className="p-2">{[p.city, p.state].filter(Boolean).join(", ") || "—"}{p.address_line && <div className="max-w-52 truncate text-xs text-muted-foreground">{p.address_line}</div>}</td>
            <td className="p-2">{p.contact_name}{p.contact_title && <div className="text-xs text-muted-foreground">{p.contact_title}</div>}{p.phone && <a href={telHref(p.phone)} className="inline-flex items-center gap-1 text-xs text-primary"><Phone className="h-3 w-3" />{p.phone}</a>}{p.email && <div className="text-xs">{p.email}</div>}</td>
            <td className="p-2 text-xs">{staffName(ctx.staff, p.assigned_rep)}</td>
            <td className="p-2">{stageLabel(p.stage)}</td>
            <td className={`p-2 text-xs ${b === "overdue" ? "font-semibold text-destructive" : ""}`}>{p.next_follow_up_at ? new Date(p.next_follow_up_at).toLocaleString() : "—"}</td>
            <td className="p-2"><div className="flex flex-wrap gap-1">{p.phone && <Button asChild size="sm" variant="outline"><a href={telHref(p.phone)} aria-label={`Call ${p.store_name}`}><Phone className="size-3.5" />Call</a></Button>}<Button asChild size="sm" variant="ghost"><Link to="/sales/prospects/$prospectId" params={{ prospectId: p.id }} search={{ log: "call" }}>Log Call</Link></Button></div></td>
          </tr>; })}
          {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">{prospects.isPending ? "Loading…" : "No saved leads match. Use Find Dealerships or Add Dealership."}</td></tr>}</tbody></table>
      </div>}
    </>}
    <AddProspectDialog open={adding} onOpenChange={setAdding} ctx={ctx} onSaved={() => { qc.invalidateQueries({ queryKey: ["diq-sales-prospects"] }); setView("leads"); }} />
  </>;
}

function FollowList({ title, items, tone, tz }: { title: string; items: { id: string; store_name: string; next_follow_up_at: string | null; phone: string | null }[]; tone: string; tz: string }) {
  return <section className="rounded-lg border bg-card p-4"><h2 className={`mb-2 font-semibold ${tone}`}>{title}</h2>
    {items.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : <ul className="space-y-1 text-sm">{items.slice(0, 8).map((p) => <li key={p.id} className="flex items-center justify-between gap-2">
      <Link to="/sales/prospects/$prospectId" params={{ prospectId: p.id }} className="truncate hover:underline">{p.store_name}</Link>
      <span className="flex items-center gap-2 text-xs text-muted-foreground">{p.next_follow_up_at && fmtInTz(p.next_follow_up_at, tz)}{p.phone && <a href={telHref(p.phone)} aria-label={`Call ${p.store_name}`} className="text-primary"><Phone className="h-3.5 w-3.5" /></a>}</span></li>)}</ul>}
  </section>;
}

function AddProspectDialog({ open, onOpenChange, ctx, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; ctx: SalesCtx; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const v = (k: string) => (String(f.get(k) ?? "").trim() || null);
    setBusy(true);
    const r = await supabase.from("diq_sales_prospects").insert({ store_name: v("store_name") ?? "", group_name: v("group_name"), address_line: v("address_line"), city: v("city"), state: v("state"), contact_name: v("contact_name"), contact_title: v("contact_title"), phone: v("phone"), email: v("email"), website: v("website"), dealership_kind: v("dealership_kind") ?? "unknown",
      stage: v("stage") ?? "new", next_follow_up_at: v("next") ? new Date(v("next")!).toISOString() : null, assigned_rep: ctx.role === "manager" ? v("rep") : ctx.userId, created_by: ctx.userId });
    setBusy(false);
    if (r.error) { toast.error(r.error.message); return; }
    toast.success("Dealership added"); onSaved(); onOpenChange(false);
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Add Dealership</DialogTitle></DialogHeader>
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <F name="store_name" label="Store name" required /><F name="group_name" label="Group" />
      <div className="sm:col-span-2"><F name="address_line" label="Business address" /></div>
      <F name="city" label="City" /><F name="state" label="State" />
      <F name="contact_name" label="Contact name" /><F name="contact_title" label="Title" />
      <F name="phone" label="Business phone" type="tel" /><F name="email" label="Email" type="email" />
      <F name="website" label="Business website" type="url" placeholder="https://" />
      <div className="grid gap-1"><Label htmlFor="dealership_kind">Dealership type</Label><select id="dealership_kind" name="dealership_kind" className={selectCls} defaultValue="unknown"><option value="unknown">Not confirmed</option><option value="independent">Independent</option><option value="franchise">Franchise</option></select></div>
      <div className="grid gap-1"><Label htmlFor="stage">Stage</Label><select id="stage" name="stage" className={selectCls}>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
      <F name="next" label="Next follow-up" type="datetime-local" />
      {ctx.role === "manager" && <div className="grid gap-1 sm:col-span-2"><Label htmlFor="rep">Assigned rep</Label><select id="rep" name="rep" defaultValue={ctx.userId} className={selectCls}><option value="">Unassigned</option>{ctx.staff.map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select></div>}
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={busy}>Save dealership</Button></div>
    </form></DialogContent></Dialog>;
}
export function F({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div className="grid gap-1"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} {...rest} /></div>;
}
