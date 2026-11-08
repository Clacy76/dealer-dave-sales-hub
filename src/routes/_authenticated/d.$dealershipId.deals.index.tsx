import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { vehiclesQuery, vehicleTitle, money } from "@/lib/inventory/queries";
import { customersQuery, customerName, dealSettingsQuery, dealsQuery, label } from "@/lib/crm/queries";
import { DEAL_DISCLAIMER, type FeeItem } from "@/lib/deals/math";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/deals/")({
  head: () => pageMeta("Deal Desk — DealerIQ Sales Hub", "Deals, pencils, trades and manager approvals."),
  component: Deals,
});

const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";
export const DEAL_STATUS_LABEL: Record<string, string> = { working: "Working", pending_approval: "Waiting for manager", approved: "Approved", declined: "Declined", fi_handoff: "In F&I", sold: "Sold", lost: "Lost" };

function Deals() {
  const { dealershipId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  const nav = useNavigate();
  const deals = useQuery(dealsQuery(dealershipId));
  const customers = useQuery(customersQuery(dealershipId));
  const vehicles = useQuery(vehiclesQuery(dealershipId));
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const { data, error } = await supabase.from("deals").insert({ dealership_id: dealershipId, customer_id: String(f.get("customer")), vehicle_id: String(f.get("vehicle")) || null, created_by: user.id }).select("id").single();
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    nav({ to: "/d/$dealershipId/deals/$dealId", params: { dealershipId, dealId: data.id } });
  }

  return (
    <>
      <PageHeader title="Deal Desk" description="Work numbers with multiple pencils, add trades and send to a manager for approval." />
      <form onSubmit={create} className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 shadow-card">
        <div className="space-y-1"><Label htmlFor="customer">Customer</Label>
          <select id="customer" name="customer" required className={`${sel} min-w-56`}>
            <option value="">Choose a lead…</option>{(customers.data ?? []).map((c) => <option key={c.id} value={c.id}>{customerName(c)}</option>)}
          </select></div>
        <div className="space-y-1"><Label htmlFor="vehicle">Vehicle</Label>
          <select id="vehicle" name="vehicle" className={`${sel} min-w-72`}>
            <option value="">No vehicle yet</option>{(vehicles.data ?? []).map((v) => <option key={v.id} value={v.id}>{vehicleTitle(v)} · {v.stock_number ?? "no stock #"} · {money(v.price)}</option>)}
          </select></div>
        <Button type="submit" disabled={busy}>Start deal</Button>
        {!customers.data?.length && <p className="w-full text-xs text-muted-foreground">Add a lead on the <Link to="/d/$dealershipId/leads" params={{ dealershipId }} className="underline">Leads</Link> page first.</p>}
      </form>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Customer</th><th className="p-3">Vehicle</th><th className="p-3">Status</th><th className="p-3">Updated</th><th /></tr></thead>
          <tbody>
            {(deals.data ?? []).map((d) => (
              <tr key={d.id} className="border-t">
                <td className="p-3 font-medium">{customerName(d.customer)}</td>
                <td className="p-3">{d.vehicle ? vehicleTitle(d.vehicle) : "—"}</td>
                <td className="p-3"><Badge variant={d.status === "pending_approval" ? "default" : "secondary"}>{DEAL_STATUS_LABEL[d.status]}</Badge></td>
                <td className="p-3 text-muted-foreground">{new Date(d.updated_at).toLocaleString()}</td>
                <td className="p-3 text-right"><Button asChild size="sm" variant="outline"><Link to="/d/$dealershipId/deals/$dealId" params={{ dealershipId, dealId: d.id }}>Open</Link></Button></td>
              </tr>
            ))}
            {!deals.data?.length && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">{deals.isLoading ? "Loading…" : "No deals yet."}</td></tr>}
          </tbody>
        </table>
      </div>
      {isManager(roles) && <DealSettings dealershipId={dealershipId} />}
    </>
  );
}

function DealSettings({ dealershipId }: { dealershipId: string }) {
  const qc = useQueryClient();
  const s = useQuery(dealSettingsQuery(dealershipId));
  const [reduces, setReduces] = useState<boolean | null>(null);
  const [rules, setRules] = useState<FeeItem[] | null>(null);
  if (s.isLoading) return null;
  const v = s.data;
  const feeRules = rules ?? ((v?.fee_rules as FeeItem[] | undefined) ?? []);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const row = {
      dealership_id: dealershipId,
      tax_rate_pct: Number(f.get("tax")), doc_fee: Number(f.get("doc")), title_reg_fee: Number(f.get("title")),
      trade_reduces_tax: reduces ?? v?.trade_reduces_tax ?? true, jurisdiction_label: String(f.get("jur")).trim() || null,
      fee_rules: feeRules.filter((r) => r.name.trim() && r.amount >= 0).map((r) => ({ name: r.name.trim().slice(0, 60), amount: r.amount, taxable: r.taxable })),
      disclosure: String(f.get("disc")).trim() || null, updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("dealer_deal_settings").upsert(row);
    if (error) { toast.error(error.message); return; }
    toast.success("Deal defaults saved.");
    qc.invalidateQueries({ queryKey: ["deal-settings", dealershipId] });
  }
  return (
    <form onSubmit={save} className="mt-8 space-y-3 rounded-lg border bg-card p-4 shadow-card">
      <h2 className="font-semibold">Deal defaults (managers)</h2>
      <p className="text-xs text-muted-foreground">{DEAL_DISCLAIMER}</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1"><Label htmlFor="jur">Tax jurisdiction</Label><Input id="jur" name="jur" defaultValue={v?.jurisdiction_label ?? ""} placeholder="e.g. Richardson, TX" /></div>
        <div className="space-y-1"><Label htmlFor="tax">Sales tax %</Label><Input id="tax" name="tax" type="number" step="0.001" min={0} max={20} defaultValue={v?.tax_rate_pct ?? 0} /></div>
        <div className="space-y-1"><Label htmlFor="doc">Doc fee $</Label><Input id="doc" name="doc" type="number" step="0.01" min={0} defaultValue={v?.doc_fee ?? 0} /></div>
        <div className="space-y-1"><Label htmlFor="title">Title & registration $</Label><Input id="title" name="title" type="number" step="0.01" min={0} defaultValue={v?.title_reg_fee ?? 0} /></div>
      </div>
      <label className="flex items-center gap-2 text-sm"><Switch checked={reduces ?? v?.trade_reduces_tax ?? true} onCheckedChange={setReduces} /> Trade-in value reduces taxable amount</label>
      <div className="space-y-2">
        <div className="text-sm font-medium">Fee rules (added to every new pencil, can be switched off per deal)</div>
        {feeRules.map((r, k) => (
          <div key={k} className="flex flex-wrap items-center gap-2">
            <Input aria-label="Fee name" value={r.name} maxLength={60} className="w-48" onChange={(e) => setRules(feeRules.map((x, j) => j === k ? { ...x, name: e.target.value } : x))} />
            <Input aria-label="Fee amount" type="number" step="0.01" min={0} value={r.amount} className="w-32" onChange={(e) => setRules(feeRules.map((x, j) => j === k ? { ...x, amount: Number(e.target.value) } : x))} />
            <label className="flex items-center gap-1 text-xs"><Switch checked={r.taxable} onCheckedChange={(t) => setRules(feeRules.map((x, j) => j === k ? { ...x, taxable: t } : x))} />Taxable</label>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRules(feeRules.filter((_, j) => j !== k))}>Remove</Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => setRules([...feeRules, { name: "", amount: 0, taxable: false }])}>Add fee rule</Button>
      </div>
      <div className="space-y-1"><Label htmlFor="disc">Dealer disclosure (printed on pencils)</Label>
        <textarea id="disc" name="disc" maxLength={2000} rows={2} defaultValue={v?.disclosure ?? ""} className="w-full rounded-md border border-input bg-background p-2 text-sm" /></div>
      <Button type="submit">Save defaults</Button>
      {!v && <p className="text-xs text-muted-foreground">No defaults saved yet. Pencils start at 0% tax and $0 fees until you set them.</p>}
    </form>
  );
}
