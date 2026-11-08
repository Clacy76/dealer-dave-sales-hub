import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { vehicleTitle, money } from "@/lib/inventory/queries";
import { customerName, dealSettingsQuery } from "@/lib/crm/queries";
import { calculatePencil, termComparison, validatePencil, DEAL_DISCLAIMER, type PencilInputs, type PencilResults } from "@/lib/deals/math";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/deals/$dealId")({
  head: () => pageMeta("Deal worksheet — DealerIQ Sales Hub", "Pencil a deal with trades, taxes, fees and payments."),
  component: Desk,
});

const STATUS: Record<string, string> = { working: "Working", pending_approval: "Waiting for manager", approved: "Approved", declined: "Declined", sold: "Sold", lost: "Lost" };
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

function Desk() {
  const { dealershipId, dealId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const deal = useQuery({
    queryKey: ["deal", dealId],
    queryFn: async () => {
      const { data, error } = await supabase.from("deals").select("*, customer:customers(first_name, last_name, phone, email), vehicle:vehicles(year, make, model, trim_level, stock_number, vin, price, msrp)").eq("id", dealId).single();
      if (error) throw error; return data;
    },
  });
  const trades = useQuery({ queryKey: ["trades", dealId], queryFn: async () => {
    const { data, error } = await supabase.from("deal_trades").select("*").eq("deal_id", dealId).order("created_at"); if (error) throw error; return data; } });
  const pencils = useQuery({ queryKey: ["pencils", dealId], queryFn: async () => {
    const { data, error } = await supabase.from("deal_pencils").select("*").eq("deal_id", dealId).order("created_at"); if (error) throw error; return data; } });
  const settings = useQuery(dealSettingsQuery(dealershipId));
  const refresh = () => ["deal", "trades", "pencils"].forEach((k) => qc.invalidateQueries({ queryKey: [k, dealId] }));

  if (deal.isLoading || settings.isLoading) return <p role="status" className="text-muted-foreground">Loading…</p>;
  if (!deal.data) return <p>Deal not found or you don't have access.</p>;
  const d = deal.data;
  const editable = d.status === "working" || d.status === "declined";
  const manager = isManager(roles);

  async function setStatus(patch: { status: string; submitted_pencil_id?: string; decision_note?: string | null }) {
    const { error } = await supabase.from("deals").update(patch).eq("id", dealId);
    if (error) { toast.error(error.message); return; }
    toast.success(`Deal is now: ${STATUS[patch.status]}`);
    refresh(); qc.invalidateQueries({ queryKey: ["deals", dealershipId] });
  }

  return (
    <>
      <p className="mb-2 text-sm"><Link to="/d/$dealershipId/deals" params={{ dealershipId }} className="text-muted-foreground underline">← All deals</Link></p>
      <PageHeader title={`${customerName(d.customer)} — ${d.vehicle ? vehicleTitle(d.vehicle) : "No vehicle"}`}
        description={d.vehicle ? `Stock ${d.vehicle.stock_number ?? "—"} · VIN ${d.vehicle.vin ?? "—"} · Advertised ${money(d.vehicle.price)} · MSRP ${money(d.vehicle.msrp)}` : "Pick a vehicle when starting a deal to prefill price."} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge className="text-sm">{STATUS[d.status]}</Badge>
        {d.decision_note && <span className="text-sm text-muted-foreground">Manager note: {d.decision_note}</span>}
        {d.status === "approved" && <><Button size="sm" onClick={() => setStatus({ status: "sold" })}>Mark sold</Button></>}
        {!["sold", "lost"].includes(d.status) && <Button size="sm" variant="ghost" onClick={() => setStatus({ status: "lost" })}>Mark lost</Button>}
      </div>
      <Alert className="mb-4"><AlertDescription>{DEAL_DISCLAIMER}</AlertDescription></Alert>

      {d.status === "pending_approval" && (
        <ApprovalPanel manager={manager} pencil={pencils.data?.find((p) => p.id === d.submitted_pencil_id)} onDecide={(status, note) => setStatus({ status, decision_note: note })} />
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <PencilEditor key={`${pencils.data?.length}-${trades.data?.length}`} editable={editable} defaults={{
          sellingPrice: Number(d.vehicle?.price ?? 0), taxRatePct: Number(settings.data?.tax_rate_pct ?? 0), docFee: Number(settings.data?.doc_fee ?? 0),
          titleRegFee: Number(settings.data?.title_reg_fee ?? 0), tradeReducesTax: settings.data?.trade_reduces_tax ?? true,
        }} trades={(trades.data ?? []).map((t) => ({ allowance: Number(t.allowance), payoff: Number(t.payoff) }))}
          last={pencils.data?.at(-1)?.inputs as PencilInputs | undefined}
          onSave={async (labelText, inputs, results) => {
            const { error } = await supabase.from("deal_pencils").insert({ dealership_id: dealershipId, deal_id: dealId, label: labelText, inputs, results, created_by: user.id });
            if (error) { toast.error(error.message); return; }
            toast.success("Pencil saved. Saved pencils cannot be edited, only added.");
            refresh();
          }} />
        <Trades dealershipId={dealershipId} dealId={dealId} editable={editable} rows={trades.data ?? []} onChange={refresh} />
      </div>

      <h2 className="mb-2 mt-8 font-semibold">Saved pencils</h2>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr>
            <th className="p-2">Pencil</th><th className="p-2">Price</th><th className="p-2">Down</th><th className="p-2">Trade equity</th><th className="p-2">Financed</th><th className="p-2">Term / APR</th><th className="p-2">Payment</th><th /></tr></thead>
          <tbody>
            {(pencils.data ?? []).map((p) => {
              const i = p.inputs as PencilInputs; const r = p.results as PencilResults;
              const tag = p.id === d.approved_pencil_id ? "Approved" : p.id === d.submitted_pencil_id && d.status === "pending_approval" ? "Submitted" : null;
              return (
                <tr key={p.id} className="border-t">
                  <td className="p-2 font-medium">{p.label} {tag && <Badge variant="secondary">{tag}</Badge>}<div className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleString()}</div></td>
                  <td className="p-2">{usd(i.sellingPrice)}</td><td className="p-2">{usd(i.cashDown)}</td><td className="p-2">{usd(r.tradeEquity)}</td>
                  <td className="p-2">{usd(r.amountFinanced)}</td><td className="p-2">{i.termMonths} mo · {i.aprPct}%</td><td className="p-2 font-semibold">{usd(r.monthlyPayment)}</td>
                  <td className="p-2 text-right">{editable && <Button size="sm" variant="outline" onClick={() => setStatus({ status: "pending_approval", submitted_pencil_id: p.id })}>Send to manager</Button>}</td>
                </tr>
              );
            })}
            {!pencils.data?.length && <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">No saved pencils yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="mt-8 rounded-lg border border-dashed p-4 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled>Submit credit application</Button>
          <span className="text-muted-foreground">Not set up. Credit applications are switched off: no SSNs are collected and nothing is sent to RouteOne, Dealertrack or any lender until a compliant provider, customer consent and a security review are approved.</span>
        </div>
      </div>
    </>
  );
}

function ApprovalPanel({ manager, pencil, onDecide }: { manager: boolean; pencil: { label: string; results: unknown } | undefined; onDecide: (s: string, note: string | null) => void }) {
  const [note, setNote] = useState("");
  const r = pencil?.results as PencilResults | undefined;
  return (
    <div className="mb-6 rounded-lg border-2 border-primary bg-card p-4">
      <div className="font-semibold">Waiting for manager approval: {pencil?.label}</div>
      {r && <p className="text-sm text-muted-foreground">Financed {usd(r.amountFinanced)} · Payment {usd(r.monthlyPayment)} · Total {usd(r.totalPrice)}</p>}
      {manager ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Input placeholder="Note to the salesperson (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="max-w-md" maxLength={500} />
          <Button onClick={() => onDecide("approved", note || null)}>Approve</Button>
          <Button variant="outline" onClick={() => onDecide("declined", note || null)}>Decline</Button>
        </div>
      ) : <p className="mt-2 text-sm">A sales manager or owner must approve or decline. Pencils are locked meanwhile.</p>}
    </div>
  );
}

type Defaults = Pick<PencilInputs, "sellingPrice" | "taxRatePct" | "docFee" | "titleRegFee" | "tradeReducesTax">;

function PencilEditor({ editable, defaults, trades, last, onSave }: {
  editable: boolean; defaults: Defaults; trades: PencilInputs["trades"]; last: PencilInputs | undefined;
  onSave: (label: string, i: PencilInputs, r: PencilResults) => Promise<void>;
}) {
  const [i, setI] = useState<PencilInputs>(() => ({
    accessories: 0, otherFees: 0, docFeeTaxable: true, rebate: 0, rebateReducesTax: false, cashDown: 0, termMonths: 72, aprPct: 6.9,
    ...defaults, ...(last ?? {}), trades,
  }));
  const [labelText, setLabel] = useState("");
  const errors = validatePencil(i);
  const r = useMemo(() => calculatePencil(i), [i]);
  const terms = useMemo(() => termComparison(i), [i]);
  const num = (k: keyof PencilInputs, l: string, step = "0.01") => (
    <div className="space-y-1"><Label htmlFor={`p-${k}`}>{l}</Label>
      <Input id={`p-${k}`} type="number" step={step} disabled={!editable} value={String(i[k])} onChange={(e) => setI({ ...i, [k]: e.target.value === "" ? 0 : Number(e.target.value) })} /></div>
  );
  const sw = (k: "docFeeTaxable" | "tradeReducesTax" | "rebateReducesTax", l: string) => (
    <label className="flex items-center gap-2 text-sm"><Switch disabled={!editable} checked={i[k]} onCheckedChange={(v) => setI({ ...i, [k]: v })} />{l}</label>
  );
  return (
    <section className="rounded-lg border bg-card p-4 shadow-card">
      <h2 className="mb-3 font-semibold">Worksheet</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {num("sellingPrice", "Selling price $")}{num("accessories", "Dealer accessories / products $")}{num("rebate", "Rebate $ (verified only)")}
        {num("docFee", "Doc fee $")}{num("titleRegFee", "Title & registration $")}{num("otherFees", "Other fees $")}
        {num("taxRatePct", "Sales tax %", "0.001")}{num("cashDown", "Cash down $")}
        <div />
        {num("termMonths", "Term (months)", "1")}{num("aprPct", "APR %", "0.01")}
      </div>
      <div className="mt-3 flex flex-wrap gap-4">{sw("docFeeTaxable", "Doc fee taxable")}{sw("tradeReducesTax", "Trade reduces tax")}{sw("rebateReducesTax", "Rebate reduces tax")}</div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-md bg-muted/50 p-3 text-sm sm:grid-cols-3">
        {([["Trade allowance", r.tradeAllowance], ["Trade payoff", r.tradePayoff], ["Trade equity", r.tradeEquity], ["Taxable amount", r.taxableAmount], ["Sales tax", r.salesTax], ["Fees", r.fees],
          ["Total price", r.totalPrice], ["Amount financed", r.amountFinanced], ["Finance charge", r.financeCharge]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className={v < 0 ? "font-medium text-destructive" : "font-medium"}>{usd(v)}</dd></div>
        ))}
        <div className="col-span-full mt-2 border-t pt-2"><dt className="text-xs text-muted-foreground">Estimated monthly payment</dt><dd className="font-display text-2xl font-bold">{usd(r.monthlyPayment)}</dd></div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">{terms.map((t) => <span key={t.termMonths} className="rounded border px-2 py-1">{t.termMonths} mo: <b>{usd(t.monthlyPayment)}</b></span>)}</div>
      {errors.length > 0 && <ul className="mt-3 text-sm text-destructive">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {editable ? (
        <div className="mt-4 flex gap-2">
          <Input placeholder="Pencil name, e.g. 72 mo with $3k down" value={labelText} onChange={(e) => setLabel(e.target.value)} maxLength={60} className="max-w-sm" aria-label="Pencil name" />
          <Button disabled={errors.length > 0} onClick={() => onSave(labelText.trim() || `Pencil ${new Date().toLocaleTimeString()}`, i, r)}>Save pencil</Button>
        </div>
      ) : <p className="mt-4 text-sm text-muted-foreground">Pencils are locked while the deal is waiting for approval or closed.</p>}
    </section>
  );
}

function Trades({ dealershipId, dealId, editable, rows, onChange }: {
  dealershipId: string; dealId: string; editable: boolean; onChange: () => void;
  rows: { id: string; description: string; vin: string | null; mileage: number | null; acv: number | null; allowance: number; payoff: number; payoff_lender: string | null; payoff_good_through: string | null }[];
}) {
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    const n = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
    const { error } = await supabase.from("deal_trades").insert({
      dealership_id: dealershipId, deal_id: dealId, description: String(f.get("desc")).trim(), vin: String(f.get("vin")).trim().toUpperCase() || null,
      mileage: n("miles"), acv: n("acv"), allowance: n("allow") ?? 0, payoff: n("payoff") ?? 0,
      payoff_lender: String(f.get("lender")).trim() || null, payoff_good_through: String(f.get("thru")) || null,
    });
    if (error) { toast.error(error.message); return; }
    form.reset(); onChange();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("deal_trades").delete().eq("id", id);
    if (error) toast.error(error.message); else onChange();
  }
  return (
    <section className="rounded-lg border bg-card p-4 shadow-card">
      <h2 className="mb-3 font-semibold">Trade-ins</h2>
      <ul className="mb-4 space-y-2 text-sm">
        {rows.map((t) => {
          const eq = Number(t.allowance) - Number(t.payoff);
          return (
            <li key={t.id} className="rounded border p-2">
              <div className="flex justify-between"><b>{t.description}</b>{editable && <button className="text-xs text-destructive underline" onClick={() => remove(t.id)}>Remove</button>}</div>
              <div className="text-xs text-muted-foreground">{t.vin ?? "No VIN"} · {t.mileage?.toLocaleString() ?? "—"} mi · ACV {t.acv != null ? usd(Number(t.acv)) : "—"}</div>
              <div>Allowance {usd(Number(t.allowance))} − Payoff {usd(Number(t.payoff))} = <b className={eq < 0 ? "text-destructive" : ""}>{usd(eq)} {eq < 0 ? "(negative equity)" : "equity"}</b></div>
              {t.payoff_lender && <div className="text-xs">Payoff to {t.payoff_lender}{t.payoff_good_through ? `, good through ${t.payoff_good_through}` : " (no good-through date, verify with lender)"}</div>}
            </li>
          );
        })}
        {!rows.length && <li className="text-muted-foreground">No trade-in.</li>}
      </ul>
      {editable && (
        <form onSubmit={add} className="grid grid-cols-2 gap-2 text-sm">
          <Input name="desc" required placeholder="2019 Honda Accord EX" className="col-span-2" aria-label="Trade description" maxLength={200} />
          <Input name="vin" placeholder="VIN" maxLength={17} aria-label="Trade VIN" />
          <Input name="miles" type="number" min={0} placeholder="Mileage" aria-label="Trade mileage" />
          <Input name="acv" type="number" step="0.01" min={0} placeholder="Appraised value (ACV)" aria-label="Appraised value" />
          <Input name="allow" type="number" step="0.01" min={0} placeholder="Trade allowance" aria-label="Trade allowance" required />
          <Input name="payoff" type="number" step="0.01" min={0} placeholder="Payoff amount" aria-label="Payoff amount" />
          <Input name="lender" placeholder="Payoff lender" aria-label="Payoff lender" />
          <Input name="thru" type="date" aria-label="Payoff good through" className="col-span-2" />
          <Button type="submit" className="col-span-2">Add trade</Button>
          <p className="col-span-2 text-xs text-muted-foreground">Payoffs are entered by staff from the customer's lender. No automatic payoff lookup is connected.</p>
        </form>
      )}
    </section>
  );
}
