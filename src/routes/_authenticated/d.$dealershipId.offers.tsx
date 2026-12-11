import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Trash2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { DEFAULT_ESCALATION } from "@/lib/deals/negotiation";
import { PROGRAM_KINDS, PROTECTION_CATEGORIES, describeProgram, describeProduct, isProgramLive, type Program, type ProtectionProduct } from "@/lib/deals/programs";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/offers")({
  head: () => pageMeta("Rates, Incentives & Protection — DealerIQ", "Dealer rebates, special rates, incentives, giveaways, guarantees and extended warranty programs used by D.A.I.V.E."),
  component: OffersPage,
});

const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const num = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); return s === "" ? null : Number(s); };
const txt = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); return s === "" ? null : s; };

function OffersPage() {
  const { dealershipId } = Route.useParams();
  const { roles, user } = useWorkspace(dealershipId);
  const canEdit = isManager(roles);
  return (
    <>
      <PageHeader title="Rates, Incentives & Protection" description="What D.A.I.V.E. and your team can offer: rebates, special rates, incentives, giveaways, guarantees and extended warranty programs." />
      {!canEdit && <p className="mb-4 text-sm text-muted-foreground">View only — owners and store admins can make changes.</p>}
      <Programs dealershipId={dealershipId} canEdit={canEdit} userId={user.id} />
      <DaveAuthority dealershipId={dealershipId} canEdit={canEdit} userId={user.id} />
      <Products dealershipId={dealershipId} canEdit={canEdit} userId={user.id} />
    </>
  );
}

function Programs({ dealershipId, canEdit, userId }: { dealershipId: string; canEdit: boolean; userId: string }) {
  const qc = useQueryClient();
  const key = ["dealer-programs", dealershipId];
  const q = useQuery({ queryKey: key, queryFn: async () => { const r = await supabase.from("dealer_programs").select("*").eq("dealership_id", dealershipId).order("created_at", { ascending: false }); if (r.error) throw r.error; return r.data as unknown as Program[]; } });
  const [editing, setEditing] = useState<Program | "new" | null>(null);
  const [kind, setKind] = useState("rebate");

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const row = { kind: String(f.get("kind")), title: String(f.get("title")).trim(), details: txt(f.get("details")), amount: num(f.get("amount")), apr_pct: num(f.get("apr_pct")),
      term_min: num(f.get("term_min")), term_max: num(f.get("term_max")), vehicle_condition: String(f.get("vehicle_condition")), applies_to: txt(f.get("applies_to")),
      starts_on: txt(f.get("starts_on")), ends_on: txt(f.get("ends_on")), fine_print: txt(f.get("fine_print")), min_credit_score: num(f.get("min_credit_score")), active: f.get("active") === "on", updated_at: new Date().toISOString() };
    if (row.kind === "special_rate" && row.apr_pct == null) { toast.error("A special rate needs an APR."); return; }
    const r = editing === "new" ? await supabase.from("dealer_programs").insert({ ...row, dealership_id: dealershipId, created_by: userId }) : await supabase.from("dealer_programs").update(row).eq("id", (editing as Program).id);
    if (r.error) { toast.error(/check/i.test(r.error.message) ? "Please check the numbers and dates." : r.error.message); return; }
    toast.success("Saved"); setEditing(null); qc.invalidateQueries({ queryKey: key });
  }
  async function remove(p: Program) { if (!confirm(`Delete "${p.title}"?`)) return; const r = await supabase.from("dealer_programs").delete().eq("id", p.id); if (r.error) toast.error(r.error.message); else qc.invalidateQueries({ queryKey: key }); }

  const e = editing && editing !== "new" ? editing : null;
  const k = editing ? kind : "rebate";
  return (
    <section className="mb-8 rounded-lg border bg-card p-6 shadow-card">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div><h2 className="font-bold">Rebates, rates, incentives & specials</h2><p className="text-xs text-muted-foreground">Expired or switched-off items are never shown to D.A.I.V.E.</p></div>
        {canEdit && !editing && <Button size="sm" onClick={() => { setKind("rebate"); setEditing("new"); }}><Plus className="size-4" />Add</Button>}
      </div>
      {editing && (
        <form key={e?.id ?? "new"} onSubmit={save} className="mb-6 grid gap-3 rounded-md border p-4 md:grid-cols-2">
          <div><Label>Type</Label><select name="kind" className={sel} defaultValue={e?.kind ?? "rebate"} onChange={(x) => setKind(x.target.value)}>{PROGRAM_KINDS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
          <div><Label>Title</Label><Input name="title" required maxLength={120} defaultValue={e?.title} placeholder="e.g. $1,500 Holiday Rebate" /></div>
          <div><Label>Amount ($)</Label><Input name="amount" type="number" min={0} step="0.01" defaultValue={e?.amount ?? ""} /></div>
          <div><Label>APR (%) {k === "special_rate" && "*"}</Label><Input name="apr_pct" type="number" min={0} max={36} step="0.01" required={k === "special_rate"} defaultValue={e?.apr_pct ?? ""} /></div>
          <div><Label>Minimum self-reported credit score</Label><Input name="min_credit_score" type="number" min={300} max={900} defaultValue={e?.min_credit_score ?? ""} placeholder="e.g. 700 (optional)" /><p className="mt-1 text-xs text-muted-foreground">Only decides which specials D.A.I.V.E. lists to a shopper. Always shown “with approved credit”; never a credit decision.</p></div>
          <div><Label>Shortest term (months)</Label><Input name="term_min" type="number" min={12} max={96} defaultValue={e?.term_min ?? ""} /></div>
          <div><Label>Longest term (months)</Label><Input name="term_max" type="number" min={12} max={96} defaultValue={e?.term_max ?? ""} /></div>
          <div><Label>Vehicles</Label><select name="vehicle_condition" className={sel} defaultValue={e?.vehicle_condition ?? "any"}><option value="any">New and used</option><option value="new">New only</option><option value="used">Used only</option><option value="certified">Certified only</option></select></div>
          <div><Label>Applies to (models)</Label><Input name="applies_to" maxLength={200} defaultValue={e?.applies_to ?? ""} placeholder="e.g. 2026 Atlas, Tiguan" /></div>
          <div><Label>Starts</Label><Input name="starts_on" type="date" defaultValue={e?.starts_on ?? ""} /></div>
          <div><Label>Ends</Label><Input name="ends_on" type="date" defaultValue={e?.ends_on ?? ""} /></div>
          <div className="md:col-span-2"><Label>Details</Label><Textarea name="details" maxLength={2000} defaultValue={e?.details ?? ""} placeholder="What the customer gets, e.g. free oil changes for life, family guarantee…" /></div>
          <div className="md:col-span-2"><Label>Fine print / eligibility</Label><Textarea name="fine_print" maxLength={2000} defaultValue={e?.fine_print ?? ""} placeholder="With approved credit, not combinable with…" /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={e?.active ?? true} /> Active</label>
          <div className="flex justify-end gap-2 md:col-span-2"><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      )}
      {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !q.data?.length ? <p className="text-sm text-muted-foreground">Nothing added yet.</p> : (
        <ul className="divide-y">
          {q.data.map((p) => { const live = isProgramLive(p, new Date()); return (
            <li key={p.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0"><p className="text-xs font-semibold uppercase text-muted-foreground">{PROGRAM_KINDS.find((x) => x.value === p.kind)?.label} {!live && "· not live"}</p>
                <p className="text-sm font-medium">{describeProgram(p)}</p>{p.details && <p className="text-xs text-muted-foreground">{p.details}</p>}</div>
              {canEdit && <div className="flex shrink-0 gap-1"><Button size="icon" variant="ghost" aria-label={`Edit ${p.title}`} onClick={() => { setKind(p.kind); setEditing(p); }}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={`Delete ${p.title}`} onClick={() => void remove(p)}><Trash2 className="size-4" /></Button></div>}
            </li>); })}
        </ul>
      )}
    </section>
  );
}

function Products({ dealershipId, canEdit, userId }: { dealershipId: string; canEdit: boolean; userId: string }) {
  const qc = useQueryClient();
  const key = ["dealer-protection", dealershipId];
  const q = useQuery({ queryKey: key, queryFn: async () => { const r = await supabase.from("dealer_protection_products").select("*").eq("dealership_id", dealershipId).order("created_at", { ascending: false }); if (r.error) throw r.error; return r.data as unknown as ProtectionProduct[]; } });
  const [editing, setEditing] = useState<ProtectionProduct | "new" | null>(null);

  async function save(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault(); const f = new FormData(ev.currentTarget);
    const row = { category: String(f.get("category")), name: String(f.get("name")).trim(), provider: txt(f.get("provider")), coverage: txt(f.get("coverage")), term_months: num(f.get("term_months")),
      mileage_limit: num(f.get("mileage_limit")), price_from: num(f.get("price_from")), price_to: num(f.get("price_to")), vehicle_condition: String(f.get("vehicle_condition")),
      eligibility: txt(f.get("eligibility")), active: f.get("active") === "on", updated_at: new Date().toISOString() };
    const r = editing === "new" ? await supabase.from("dealer_protection_products").insert({ ...row, dealership_id: dealershipId, created_by: userId }) : await supabase.from("dealer_protection_products").update(row).eq("id", (editing as ProtectionProduct).id);
    if (r.error) { toast.error(/check/i.test(r.error.message) ? "Please check the numbers (lowest price can't exceed highest)." : r.error.message); return; }
    toast.success("Saved"); setEditing(null); qc.invalidateQueries({ queryKey: key });
  }
  async function remove(p: ProtectionProduct) { if (!confirm(`Delete "${p.name}"?`)) return; const r = await supabase.from("dealer_protection_products").delete().eq("id", p.id); if (r.error) toast.error(r.error.message); else qc.invalidateQueries({ queryKey: key }); }

  const e = editing && editing !== "new" ? editing : null;
  return (
    <section className="mb-8 rounded-lg border bg-card p-6 shadow-card">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div><h2 className="font-bold">Extended warranties & protection products</h2><p className="text-xs text-muted-foreground">D.A.I.V.E. only mentions products listed and active here.</p></div>
        {canEdit && !editing && <Button size="sm" onClick={() => setEditing("new")}><Plus className="size-4" />Add</Button>}
      </div>
      {editing && (
        <form key={e?.id ?? "new"} onSubmit={save} className="mb-6 grid gap-3 rounded-md border p-4 md:grid-cols-2">
          <div><Label>Category</Label><select name="category" className={sel} defaultValue={e?.category ?? "service_contract"}>{PROTECTION_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div><Label>Product name</Label><Input name="name" required maxLength={120} defaultValue={e?.name} placeholder="e.g. Platinum Powertrain Plus" /></div>
          <div><Label>Provider</Label><Input name="provider" maxLength={120} defaultValue={e?.provider ?? ""} /></div>
          <div><Label>Vehicles</Label><select name="vehicle_condition" className={sel} defaultValue={e?.vehicle_condition ?? "any"}><option value="any">New and used</option><option value="new">New only</option><option value="used">Used only</option><option value="certified">Certified only</option></select></div>
          <div><Label>Term (months)</Label><Input name="term_months" type="number" min={1} max={240} defaultValue={e?.term_months ?? ""} /></div>
          <div><Label>Mileage limit</Label><Input name="mileage_limit" type="number" min={0} defaultValue={e?.mileage_limit ?? ""} /></div>
          <div><Label>Price from ($)</Label><Input name="price_from" type="number" min={0} step="0.01" defaultValue={e?.price_from ?? ""} /></div>
          <div><Label>Price to ($)</Label><Input name="price_to" type="number" min={0} step="0.01" defaultValue={e?.price_to ?? ""} /></div>
          <div className="md:col-span-2"><Label>What it covers</Label><Textarea name="coverage" maxLength={2000} defaultValue={e?.coverage ?? ""} /></div>
          <div className="md:col-span-2"><Label>Eligibility</Label><Textarea name="eligibility" maxLength={1000} defaultValue={e?.eligibility ?? ""} placeholder="e.g. under 100k miles, 10 model years or newer" /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={e?.active ?? true} /> Active</label>
          <div className="flex justify-end gap-2 md:col-span-2"><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      )}
      {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !q.data?.length ? <p className="text-sm text-muted-foreground">Nothing added yet.</p> : (
        <ul className="divide-y">
          {q.data.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0"><p className="text-xs font-semibold uppercase text-muted-foreground">{PROTECTION_CATEGORIES.find(([v]) => v === p.category)?.[1]} {!p.active && "· off"}</p>
                <p className="text-sm font-medium">{describeProduct(p)}</p>{p.coverage && <p className="text-xs text-muted-foreground">{p.coverage}</p>}</div>
              {canEdit && <div className="flex shrink-0 gap-1"><Button size="icon" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={`Delete ${p.name}`} onClick={() => void remove(p)}><Trash2 className="size-4" /></Button></div>}
            </li>))}
        </ul>
      )}
    </section>
  );
}

const ESCALATE_TO: [string, string][] = [["sales_manager", "Sales Manager"], ["finance_manager", "Finance Manager"], ["general_sales_manager", "GSM"], ["general_manager", "General Manager"], ["owner", "Owner"]];

function DaveAuthority({ dealershipId, canEdit, userId }: { dealershipId: string; canEdit: boolean; userId: string }) {
  const qc = useQueryClient();
  const key = ["dave-limits", dealershipId];
  const q = useQuery({ queryKey: key, queryFn: async () => { const r = await supabase.from("dealer_dave_limits").select("max_discount_pct,escalation_roles").eq("dealership_id", dealershipId).maybeSingle(); if (r.error) throw r.error; return r.data; } });
  const [saving, setSaving] = useState(false);
  async function save(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault(); const f = new FormData(ev.currentTarget);
    const pct = Number(f.get("max_discount_pct") || 0); const roles = f.getAll("escalation_roles").map(String);
    if (!(pct >= 0 && pct <= 25)) { toast.error("Discount must be between 0% and 25%."); return; }
    if (!roles.length) { toast.error("Pick at least one manager to escalate to."); return; }
    setSaving(true);
    const r = await supabase.from("dealer_dave_limits").upsert({ dealership_id: dealershipId, max_discount_pct: pct, escalation_roles: roles, updated_by: userId, updated_at: new Date().toISOString() });
    setSaving(false);
    if (r.error) { toast.error(r.error.message); return; }
    toast.success("Saved"); qc.invalidateQueries({ queryKey: key });
  }
  const roles = q.data?.escalation_roles ?? DEFAULT_ESCALATION;
  return (
    <section className="mb-8 rounded-lg border bg-card p-6 shadow-card">
      <h2 className="font-bold">D.A.I.V.E. discount authority</h2>
      <p className="mb-4 text-xs text-muted-foreground">The most D.A.I.V.E. may work within off the listed price. Anything beyond it — or any car without a listed price — is escalated to the managers you pick. D.A.I.V.E. never tells shoppers this number.</p>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <form key={JSON.stringify(q.data ?? null)} onSubmit={save} className="grid gap-4 md:grid-cols-2">
          <div><Label htmlFor="max_discount_pct">Additional discount allowed (%)</Label><Input id="max_discount_pct" name="max_discount_pct" type="number" min={0} max={25} step="0.25" disabled={!canEdit} defaultValue={q.data?.max_discount_pct ?? 0} /><p className="mt-1 text-xs text-muted-foreground">0% means every price request goes to a manager.</p></div>
          <fieldset><legend className="text-sm font-medium">Escalate beyond that to</legend><div className="mt-2 flex flex-wrap gap-3">{ESCALATE_TO.map(([v, l]) => <label key={v} className="flex items-center gap-2 text-sm"><input type="checkbox" name="escalation_roles" value={v} disabled={!canEdit} defaultChecked={roles.includes(v)} />{l}</label>)}</div></fieldset>
          {canEdit && <div className="flex justify-end md:col-span-2"><Button type="submit" disabled={saving}>Save</Button></div>}
        </form>
      )}
    </section>
  );
}
