import { useT } from "@/lib/i18n";
import { STATUS_KEYS } from "@/lib/i18n/messages";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ComponentType } from "react";
import { toast } from "sonner";
import { Search, Plus, Users, UserPlus, Handshake, Trophy, ChevronRight, Car } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { customersQuery, LEAD_SOURCES, LEAD_STATUSES, label } from "@/lib/crm/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/leads/")({
  head: () => pageMeta("Leads — DealerIQ Sales Hub", "Search and organize your dealership's customers by status, then open a lead for its next action."),
  component: Leads,
});

const sel = "h-10 rounded-md border border-input bg-background px-2 text-sm";
export const STATUS_TONE: Record<string, string> = {
  new: "bg-kpi-blue/12 text-kpi-blue", contacted: "bg-kpi-teal/15 text-kpi-teal", qualified: "bg-kpi-purple/12 text-kpi-purple",
  appointment: "bg-kpi-amber/20 text-kpi-amber", negotiating: "bg-kpi-amber/20 text-kpi-amber", sold: "bg-kpi-green/15 text-kpi-green", lost: "bg-muted text-muted-foreground",
};

function Leads() {
  const { dealershipId } = Route.useParams();
  const { user } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const customers = useQuery(customersQuery(dealershipId));
  const team = useQuery(teamQuery(dealershipId));
  const vehicles = useQuery({ queryKey: ["lead-vehicles", dealershipId], queryFn: async () => {
    const { data, error } = await supabase.from("vehicles").select("id, year, make, model").eq("dealership_id", dealershipId); if (error) throw error; return data; } });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const people = (team.data ?? []).filter((m) => m.active);
  const nameOf = (id: string | null) => { const p = people.find((m) => m.user_id === id)?.profile; return id ? (p?.full_name || p?.email || "Teammate") : "Unassigned"; };
  const vehOf = (id: string | null) => { const v = (vehicles.data ?? []).find((x) => x.id === id); return v ? [v.year, v.make, v.model].filter(Boolean).join(" ") : null; };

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
  const all = customers.data ?? [];
  const count = (s: string) => all.filter((c) => c.status === s).length;
  const rows = all.filter((c) => (!status || c.status === status) &&
    (!q || `${c.first_name} ${c.last_name ?? ""} ${c.phone ?? ""} ${c.email ?? ""} ${vehOf(c.vehicle_id) ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const working = all.filter((c) => ["contacted", "qualified", "appointment", "negotiating"].includes(c.status)).length;

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">Sales · Leads</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold">{t("leads.title")}</h1>
          <p className="text-xs text-muted-foreground">Every status or assignment change is logged. Salespeople see only their own leads.</p>
        </div>
        <Button onClick={() => setOpen(true)} className="min-h-11"><Plus className="size-4" /> {t("leads.add")}</Button>
      </header>

      <dl aria-label="Lead tallies" className="crm-desk-tallies grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label={t("leads.total")} value={all.length} icon={Users} bar="bg-kpi-blue" chip="bg-kpi-blue/12 text-kpi-blue" />
        <Metric label={t("status.new")} value={count("new")} icon={UserPlus} bar="bg-kpi-teal" chip="bg-kpi-teal/15 text-kpi-teal" />
        <Metric label="Working" value={working} icon={Handshake} bar="bg-kpi-amber" chip="bg-kpi-amber/20 text-kpi-amber" />
        <Metric label={t("status.sold")} value={count("sold")} icon={Trophy} bar="bg-kpi-green" chip="bg-kpi-green/15 text-kpi-green" />
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1"><Search className="absolute start-3 top-3 size-4 text-muted-foreground" />
          <Input className="h-10 ps-9" placeholder={t("leads.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" /></div>
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1">
          {[["", `${t("leads.all")} ${all.length}`], ...LEAD_STATUSES.map((s) => [s, `${st(s)} ${count(s)}`])].map(([k, l]) => (
            <Button variant="ghost" key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k ?? "")} className={cn("crm-desk-control min-h-10 rounded-full px-3 text-xs font-semibold", status === k ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-border hover:text-foreground")}>{l}</Button>
          ))}
        </div>
      </div>

      <section aria-label="Lead list" className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="hidden grid-cols-[2fr_1.6fr_1fr_1fr_1fr_24px] gap-3 border-b bg-muted/40 px-4 py-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground md:grid">
          <span>{t("leads.contact")}</span><span>{t("leads.vehicle")}</span><span>{t("leads.source")}</span><span>{t("leads.status")}</span><span>{t("leads.salesperson")}</span><span />
        </div>
        <ul className="divide-y">
          {rows.map((c) => {
            const v = vehOf(c.vehicle_id);
            return (
              <li key={c.id}>
                <Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: c.id }} className="grid min-h-16 grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-muted/40 md:grid-cols-[2fr_1.6fr_1fr_1fr_1fr_24px]">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-extrabold text-primary">{`${c.first_name} ${c.last_name ?? ""}`.replace(/\[[^\]]*\]/g, "").trim().split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0"><span className="block truncate font-semibold">{c.first_name} {c.last_name}</span><span className="block truncate text-xs text-muted-foreground">{c.phone || c.email || "No contact yet"} · {new Date(c.created_at).toLocaleDateString([], { month: "short", day: "numeric" })}</span></span>
                  </span>
                  <span className={cn("justify-self-end rounded-full px-2.5 py-0.5 text-[11px] font-bold md:hidden", STATUS_TONE[c.status])}>{st(c.status)}</span>
                  <span className="col-span-2 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground md:col-span-1"><Car className="size-3.5 shrink-0" /><span className="truncate">{v ?? "No vehicle selected"}</span></span>
                  <span className="hidden text-sm md:block">{label(c.source)}</span>
                  <span className="hidden md:block"><span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", STATUS_TONE[c.status])}>{st(c.status)}</span></span>
                  <span className="hidden truncate text-sm text-muted-foreground md:block">{nameOf(c.assigned_to)}</span>
                  <ChevronRight className="hidden size-4 text-muted-foreground md:block" />
                </Link>
              </li>
            );
          })}
          {!rows.length && <li className="p-8 text-center text-sm text-muted-foreground">{customers.isLoading ? t("common.loading") : all.length ? "No leads match this search." : "No leads yet. Add your first one."}</li>}
        </ul>
      </section>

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
