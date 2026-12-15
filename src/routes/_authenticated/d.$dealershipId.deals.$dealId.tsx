import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { vehicleTitle, money } from "@/lib/inventory/queries";
import { customerName, dealSettingsQuery } from "@/lib/crm/queries";
import { daveCreateScenarios } from "@/lib/deals/dave.functions";
import { saveDealStatus } from "@/lib/deals/status";
import { useAssistantFocus, AskAssistantButton } from "@/components/assistant/AssistantDock";
import { HandoffControls } from "@/components/crm/HandoffControls";
import { DeliveryChecklist } from "@/components/hs36/DeliveryChecklist";
import { DealPaperwork } from "@/components/paperwork/DealPaperwork";
import { DealStips } from "@/components/stips/DealStips";
import {
  calculatePencil, leaseReady, paymentMatrix, validatePencil, DEAL_DISCLAIMER,
  type DealType, type FeeItem, type PencilInputs, type PencilResults,
} from "@/lib/deals/math";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/deals/$dealId")({
  head: () => pageMeta("Deal worksheet — DealerIQ Sales Hub", "Pencil a deal with trades, taxes, fees, products and payments."),
  component: Desk,
});

const STATUS: Record<string, string> = { working: "Working", pending_approval: "Waiting for manager", approved: "Approved", declined: "Declined", fi_handoff: "In F&I", sold: "Sold", lost: "Lost" };
const STEPS = [["working", "Working"], ["pending_approval", "Manager approval"], ["approved", "Approved"], ["fi_handoff", "F&I"], ["sold", "Sold"]] as const;
const TERMS = [36, 48, 60, 72, 84];
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

type Pencil = { id: string; label: string; inputs: unknown; results: unknown; created_at: string };

function Desk() {
  const { dealershipId, dealId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  useAssistantFocus({ type: "deal", id: dealId, label: "This deal" });
  const deal = useQuery({
    queryKey: ["deal", dealId],
    queryFn: async () => {
      const { data, error } = await supabase.from("deals").select("*, customer:customers(first_name, last_name, phone, email, source), vehicle:vehicles(year, make, model, trim_level, stock_number, vin, price, msrp, mileage, exterior_color, condition)").eq("id", dealId).single();
      if (error) throw error; return data;
    },
  });
  const trades = useQuery({ queryKey: ["trades", dealId], queryFn: async () => {
    const { data, error } = await supabase.from("deal_trades").select("*").eq("deal_id", dealId).order("created_at"); if (error) throw error; return data; } });
  const pencils = useQuery({ queryKey: ["pencils", dealId], queryFn: async () => {
    const { data, error } = await supabase.from("deal_pencils").select("*").eq("deal_id", dealId).order("created_at"); if (error) throw error; return data as Pencil[]; } });
  const settings = useQuery(dealSettingsQuery(dealershipId));
  const refresh = () => { ["deal", "trades", "pencils"].forEach((k) => qc.invalidateQueries({ queryKey: [k, dealId] })); qc.invalidateQueries({ queryKey: ["deals", dealershipId] }); };

  if (deal.isLoading || settings.isLoading || pencils.isLoading) return <p role="status" className="text-muted-foreground">Loading…</p>;
  if (!deal.data) return <p>Deal not found or you don't have access.</p>;
  const d = deal.data;
  const editable = d.status === "working" || d.status === "declined";
  const tradeInputs = (trades.data ?? []).map((t) => ({ allowance: Number(t.allowance), payoff: Number(t.payoff) }));
  const feeRules = (settings.data?.fee_rules as FeeItem[] | undefined) ?? [];
  const last = pencils.data?.at(-1);
  const initial: PencilInputs = {
    dealType: "finance", sellingPrice: Number(d.vehicle?.price ?? 0), accessories: 0, warranty: 0, gap: 0, productsTaxable: false,
    docFee: Number(settings.data?.doc_fee ?? 0), titleRegFee: Number(settings.data?.title_reg_fee ?? 0), otherFees: 0, extraFees: feeRules,
    docFeeTaxable: true, taxRatePct: Number(settings.data?.tax_rate_pct ?? 0), tradeReducesTax: settings.data?.trade_reduces_tax ?? true,
    rebate: 0, rebateReducesTax: false, cashDown: 0, termMonths: 72, aprPct: 6.9, msrp: Number(d.vehicle?.msrp ?? 0) || 0,
    ...((last?.inputs as PencilInputs | undefined) ?? {}), trades: tradeInputs,
  };

  async function setStatus(patch: { status: string; submitted_pencil_id?: string; decision_note?: string | null }) {
    let boardSaved: boolean;
    try { ({ boardSaved } = await saveDealStatus(dealershipId, dealId, d.customer_id, patch)); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Couldn't update the deal."); return; }
    if (patch.status === "sold") {
      if (!boardSaved) toast.error("Deal closed, but the board status was not saved. Use Record sale on the salesperson's board to retry.");
      await Promise.all(["sales-tower", "tower-salesperson-profile", "customers"].map(key => qc.invalidateQueries({ queryKey: [key, dealershipId] })));
      await qc.invalidateQueries({ queryKey: ["lead-detail", d.customer_id] });
    }
    toast.success(`Deal is now: ${STATUS[patch.status]}`);
    refresh();
  }

  return (
    <div className="pb-24">
      <p className="mb-2 text-sm"><Link to="/d/$dealershipId/deals" params={{ dealershipId }} className="text-muted-foreground underline">← All deals</Link></p>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-2xl font-bold">{customerName(d.customer)}</h1>
        <HandoffControls dealershipId={dealershipId} customerId={d.customer_id} label="Handoff / takeover" />
        {d.decision_note && <span className="text-sm text-muted-foreground">Manager note: {d.decision_note}</span>}
      </div>
      <StatusTracker status={d.status} />
      {d.status === "sold" && <DeliveryChecklist dealershipId={dealershipId} dealId={d.id} customerId={d.customer_id} />}
      <DealPaperwork dealershipId={dealershipId} dealId={d.id} manager={isManager(roles)} />
      <DealStips dealershipId={dealershipId} dealId={d.id} customerId={d.customer_id} manager={isManager(roles)} />
      {d.status === "pending_approval" && (
        <ApprovalPanel manager={isManager(roles)} pencil={pencils.data?.find((p) => p.id === d.submitted_pencil_id)} onDecide={(status, note) => setStatus({ status, decision_note: note })} />
      )}
      <Worksheet
        key={`${pencils.data?.length}-${trades.data?.length}`}
        d={d} editable={editable} initial={initial} pencils={pencils.data ?? []}
        trades={<Trades dealershipId={dealershipId} dealId={dealId} editable={editable} rows={trades.data ?? []} onChange={refresh} />}
        disclosure={settings.data?.disclosure ?? null} jurisdiction={settings.data?.jurisdiction_label ?? null}
        onSave={async (labelText, inputs, results) => {
          const { data, error } = await supabase.from("deal_pencils").insert({ dealership_id: dealershipId, deal_id: dealId, label: labelText, inputs: inputs as never, results: results as never, created_by: user.id }).select("id").single();
          if (error) { toast.error(error.message); return null; }
          toast.success("Pencil saved. Saved pencils are never edited, only added.");
          refresh(); return data.id;
        }}
        onSubmit={(pencilId) => setStatus({ status: "pending_approval", submitted_pencil_id: pencilId })}
        onStatus={(s) => setStatus({ status: s })}
        onRefresh={refresh}
      />
    </div>
  );
}

function StatusTracker({ status }: { status: string }) {
  const idx = status === "declined" ? 0 : STEPS.findIndex(([k]) => k === status);
  return (
    <ol className="mb-4 flex flex-wrap items-center gap-1 text-xs sm:text-sm" aria-label="Deal progress">
      {STEPS.map(([k, l], i) => (
        <li key={k} className="flex items-center gap-1">
          <span className={`flex items-center gap-1 rounded-full px-3 py-1 ${i < idx ? "bg-primary/15 text-foreground" : i === idx ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
            {i < idx && <Check className="h-3 w-3" />}{l}
          </span>
          {i < STEPS.length - 1 && <span className="text-muted-foreground">›</span>}
        </li>
      ))}
      {status === "declined" && <Badge variant="destructive" className="ml-2">Declined, rework and resend</Badge>}
      {status === "lost" && <Badge variant="secondary" className="ml-2">Lost</Badge>}
    </ol>
  );
}

function ApprovalPanel({ manager, pencil, onDecide }: { manager: boolean; pencil: Pencil | undefined; onDecide: (s: string, note: string | null) => void }) {
  const [note, setNote] = useState("");
  const r = pencil?.results as PencilResults | undefined;
  return (
    <div className="mb-4 rounded-lg border-2 border-primary bg-card p-4">
      <div className="font-semibold">Waiting for manager approval: {pencil?.label}</div>
      {r && <p className="text-sm text-muted-foreground">Balance {usd(r.amountFinanced)} · Payment {usd(r.monthlyPayment)} · Total {usd(r.totalPrice)}</p>}
      {manager ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Input placeholder="Note to the salesperson (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="max-w-md" maxLength={500} aria-label="Manager note" />
          <Button onClick={() => onDecide("approved", note || null)}>Approve</Button>
          <Button variant="outline" onClick={() => onDecide("declined", note || null)}>Decline</Button>
        </div>
      ) : <p className="mt-2 text-sm">A store admin or owner must approve or decline. Pencils are locked meanwhile.</p>}
    </div>
  );
}

type DealRow = { status: string; approved_pencil_id: string | null; submitted_pencil_id: string | null; id: string;
  customer: { first_name: string; last_name: string | null; phone: string | null; email: string | null; source: string } | null;
  vehicle: { year: number | null; make: string | null; model: string | null; trim_level: string | null; stock_number: string | null; vin: string | null; price: number | null; msrp: number | null; mileage: number | null; exterior_color: string | null; condition: string } | null };

function Worksheet({ d, editable, initial, pencils, trades, disclosure, jurisdiction, onSave, onSubmit, onStatus, onRefresh }: {
  d: DealRow; editable: boolean; initial: PencilInputs; pencils: Pencil[]; trades: React.ReactNode;
  disclosure: string | null; jurisdiction: string | null;
  onSave: (l: string, i: PencilInputs, r: PencilResults) => Promise<string | null>;
  onSubmit: (id: string) => void; onStatus: (s: string) => void; onRefresh: () => void;
}) {
  const [i, setI] = useState<PencilInputs>(initial);
  const [labelText, setLabel] = useState("");
  const [selected, setSelected] = useState<string | null>(pencils.at(-1)?.id ?? null);
  const type: DealType = i.dealType ?? "finance";
  const errors = validatePencil(i);
  const r = useMemo(() => calculatePencil(i), [i]);
  const aprs = useMemo(() => { const a = i.aprPct; return [a - 2, a - 1, a, a + 1, a + 2].map((x) => Math.max(0, Math.round(x * 100) / 100)).filter((x, k, arr) => arr.indexOf(x) === k); }, [i.aprPct]);
  const matrix = useMemo(() => (type === "finance" ? paymentMatrix(i, aprs, TERMS) : []), [i, aprs, type]);
  const set = (p: Partial<PencilInputs>) => setI({ ...i, ...p });
  const num = (k: keyof PencilInputs, l: string, step = "0.01") => (
    <div className="space-y-1"><Label htmlFor={`p-${k}`} className="text-xs">{l}</Label>
      <Input id={`p-${k}`} type="number" step={step} min={0} disabled={!editable} value={String(i[k] ?? 0)} onChange={(e) => set({ [k]: e.target.value === "" ? 0 : Number(e.target.value) } as Partial<PencilInputs>)} /></div>
  );
  const sw = (k: "docFeeTaxable" | "tradeReducesTax" | "rebateReducesTax" | "productsTaxable", l: string) => (
    <label className="flex items-center gap-2 text-xs"><Switch disabled={!editable} checked={!!i[k]} onCheckedChange={(v) => set({ [k]: v } as Partial<PencilInputs>)} />{l}</label>
  );
  const v = d.vehicle;
  const selPencil = pencils.find((p) => p.id === selected) ?? null;

  async function save() {
    const id = await onSave(labelText.trim() || `${type === "cash" ? "Cash" : `${i.termMonths} mo`} · ${usd(i.cashDown)} down`, i, r);
    if (id) { setSelected(id); setLabel(""); }
    return id;
  }
  function printPencil() {
    const p = selPencil ? { label: selPencil.label, i: selPencil.inputs as PencilInputs, r: selPencil.results as PencilResults } : { label: "Unsaved worksheet", i, r };
    const w = window.open("", "_blank", "width=800,height=1000"); if (!w) return;
    const row = (k: string, val: string) => `<tr><td>${k}</td><td style="text-align:right">${val}</td></tr>`;
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    w.document.write(`<html><head><title>Pencil</title><style>body{font:14px system-ui;margin:32px}table{width:100%;border-collapse:collapse}td{padding:4px 0;border-bottom:1px solid #ddd}h1{font-size:20px}.big{font-size:22px;font-weight:700}.small{font-size:11px;color:#555;margin-top:24px}</style></head><body>
      <h1>${esc(customerName(d.customer))}: ${esc(v ? vehicleTitle(v) : "Vehicle TBD")}</h1>
      <div>Stock ${esc(v?.stock_number ?? "—")} · VIN ${esc(v?.vin ?? "—")} · ${esc(p.label)} · ${esc(STATUS[d.status] ?? "")}</div>
      <table>${row("Selling price", usd(p.i.sellingPrice))}${row("Accessories", usd(p.i.accessories))}${row("Service contract", usd(p.i.warranty ?? 0))}${row("GAP", usd(p.i.gap ?? 0))}
      ${row("Fees (doc, TTL, other)", usd(p.r.fees))}${row("Sales tax", usd(p.r.salesTax))}${row("Rebate", "−" + usd(p.i.rebate))}${row("Trade equity", usd(p.r.tradeEquity))}${row("Cash down", usd(p.i.cashDown))}
      ${p.i.dealType === "cash" ? row("Cash due", usd(p.r.cashDue)) : row(p.i.dealType === "lease" ? "Adjusted cap cost" : "Balance financed", usd(p.r.amountFinanced)) + row("Term", p.i.termMonths + " months") + row(p.i.dealType === "lease" ? "Money factor" : "APR", p.i.dealType === "lease" ? String(p.i.moneyFactor) : p.i.aprPct + "%")}
      </table>${p.i.dealType !== "cash" ? `<p class="big">Estimated payment: ${usd(p.r.monthlyPayment)}/mo</p>` : ""}
      <p class="small">${esc(DEAL_DISCLAIMER)}${disclosure ? "<br/>" + esc(disclosure) : ""}</p><p class="small">Printed ${new Date().toLocaleString()}. Not a contract.</p>
      <script>window.print()</script></body></html>`);
    w.document.close();
  }

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(240px,300px)_1fr] 2xl:grid-cols-[300px_1fr_380px]">
        {/* LEFT: customer, vehicle, trade */}
        <aside className="space-y-4">
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Customer</h2>
            <div className="font-semibold">{customerName(d.customer)}</div>
            <div className="text-muted-foreground">{d.customer?.phone || "No phone"} · {d.customer?.email || "No email"}</div>
          </section>
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Vehicle</h2>
            {v ? (<>
              <div className="font-semibold">{vehicleTitle(v)}</div>
              <dl className="mt-1 grid grid-cols-2 gap-x-2 text-xs">
                <dt className="text-muted-foreground">VIN</dt><dd className="font-mono">{v.vin ?? "—"}</dd>
                <dt className="text-muted-foreground">Stock</dt><dd>{v.stock_number ?? "—"}</dd>
                <dt className="text-muted-foreground">Miles</dt><dd>{v.mileage?.toLocaleString() ?? "—"}</dd>
                <dt className="text-muted-foreground">Advertised</dt><dd>{money(v.price)}</dd>
                <dt className="text-muted-foreground">MSRP</dt><dd>{money(v.msrp)}</dd>
              </dl></>) : <p className="text-muted-foreground">No vehicle on this deal.</p>}
          </section>
          {trades}
        </aside>

        {/* CENTER: structure */}
        <section className="rounded-lg border bg-card p-4 shadow-card">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(["finance", "cash", "lease"] as const).map((t) => (
              <Button key={t} size="sm" variant={type === t ? "default" : "outline"} disabled={!editable} onClick={() => set({ dealType: t })}>
                {t === "finance" ? "Finance" : t === "cash" ? "Cash" : "Lease"}
              </Button>
            ))}
            {type === "lease" && !leaseReady(i) && <span className="text-xs text-destructive">Lease needs a verified residual, money factor and program source.</span>}
          </div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Price</h3>
          <div className="mb-3 grid gap-3 sm:grid-cols-3">{num("sellingPrice", "Selling price $")}{num("rebate", "Rebate $ (verified only)")}{num("cashDown", "Cash down $")}</div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Products</h3>
          <div className="mb-1 grid gap-3 sm:grid-cols-3">{num("warranty", "Service contract $")}{num("gap", "GAP $")}{num("accessories", "Accessories $")}</div>
          <div className="mb-3">{sw("productsTaxable", "Service contract / GAP taxed here")}</div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Fees & tax (TTL)</h3>
          <div className="mb-2 grid gap-3 sm:grid-cols-4">{num("docFee", "Doc fee $")}{num("titleRegFee", "Title & reg $")}{num("otherFees", "Other fees $")}{num("taxRatePct", "Tax %", "0.001")}</div>
          {(i.extraFees ?? []).length > 0 && (
            <ul className="mb-2 space-y-1 text-xs">
              {(i.extraFees ?? []).map((f, k) => (
                <li key={k} className="flex items-center gap-2">
                  <Switch disabled={!editable} checked={f.amount > 0} aria-label={`Include ${f.name}`}
                    onCheckedChange={(on) => set({ extraFees: (i.extraFees ?? []).map((x, j) => j === k ? { ...x, amount: on ? (initial.extraFees?.[k]?.amount || x.amount || 0) : 0 } : x) })} />
                  {f.name} {usd(f.amount)} {f.taxable ? "(taxed)" : "(not taxed)"}
                </li>
              ))}
            </ul>
          )}
          <div className="mb-3 flex flex-wrap gap-4">{sw("docFeeTaxable", "Doc fee taxed")}{sw("tradeReducesTax", "Trade credit reduces tax")}{sw("rebateReducesTax", "Rebate reduces tax")}</div>
          {type !== "cash" && (<>
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">Terms</h3>
            <div className="mb-3 grid gap-3 sm:grid-cols-4">
              {num("termMonths", "Term (months)", "1")}
              {type === "finance" ? num("aprPct", "APR %") : (<>{num("msrp", "MSRP $")}{num("residualPct", "Residual %")}{num("moneyFactor", "Money factor", "0.00001")}</>)}
            </div>
            {type === "lease" && (
              <div className="mb-3 space-y-1"><Label htmlFor="ls" className="text-xs">Lease program source (required)</Label>
                <Input id="ls" disabled={!editable} value={i.leaseSource ?? ""} maxLength={120} placeholder="e.g. Lender rate sheet, Nov 2026, tier 1" onChange={(e) => set({ leaseSource: e.target.value })} /></div>
            )}
          </>)}
          <dl data-crm-surface="inset" className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-md bg-muted/50 p-3 text-sm sm:grid-cols-3">
            {([["Trade equity", r.tradeEquity], ["Taxable amount", r.taxableAmount], ["Sales tax", r.salesTax], ["Fees", r.fees], ["Products", r.products], ["Total price", r.totalPrice],
              ...(type === "lease" && r.lease ? [["Residual", r.lease.residual], ["Rent charge / mo", r.lease.rent], ["Monthly tax", r.lease.monthlyTax]] : type === "finance" ? [["Finance charge", r.financeCharge]] : [])] as [string, number][]).map(([k, val]) => (
              <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className={val < 0 ? "font-medium text-destructive" : "font-medium"}>{usd(val)}</dd></div>
            ))}
            <div className="col-span-full mt-2 flex flex-wrap justify-between gap-2 border-t pt-2">
              <div><dt className="text-xs text-muted-foreground">{type === "cash" ? "Cash due" : type === "lease" ? "Adjusted cap cost" : "Balance financed"}</dt><dd className="font-display text-xl font-bold">{usd(type === "cash" ? r.cashDue : r.amountFinanced)}</dd></div>
              {type !== "cash" && <div className="text-right"><dt className="text-xs text-muted-foreground">Estimated payment</dt><dd className="font-display text-2xl font-bold">{usd(r.monthlyPayment)}</dd></div>}
            </div>
          </dl>
          {errors.length > 0 && <ul className="mt-2 text-sm text-destructive">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          <p className="mt-3 text-xs text-muted-foreground">{jurisdiction ? `Tax rules set for ${jurisdiction}. ` : "No tax jurisdiction set. "}{DEAL_DISCLAIMER}{disclosure ? ` ${disclosure}` : ""}</p>
        </section>

        {/* RIGHT: matrix, pencils, Dave */}
        <aside className="space-y-4 lg:col-span-2 2xl:col-span-1">
          {type === "finance" && (
            <section className="rounded-lg border bg-card p-3">
              <h2 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Payment matrix (tap to use)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr><th className="p-1 text-left">APR</th>{TERMS.map((t) => <th key={t} className="p-1 text-right">{t} mo</th>)}</tr></thead>
                  <tbody>{matrix.map((row) => (
                    <tr key={row.apr} className="border-t">
                      <td className="p-1 font-medium">{row.apr}%</td>
                      {row.payments.map((p, k) => {
                        const on = row.apr === i.aprPct && TERMS[k] === i.termMonths;
                        return <td key={k} className="p-0.5 text-right"><button disabled={!editable} onClick={() => set({ aprPct: row.apr, termMonths: TERMS[k]! })}
                          className={`w-full rounded px-1 py-1 ${on ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{usd(p)}</button></td>;
                      })}
                    </tr>))}</tbody>
                </table>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">APRs shown are what-ifs around your entry, not lender rates.</p>
            </section>
          )}
          <section className="rounded-lg border bg-card p-3">
            <h2 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Saved pencils ({pencils.length})</h2>
            <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
              {pencils.slice().reverse().map((p) => {
                const pi = p.inputs as PencilInputs; const pr = p.results as PencilResults;
                const tag = p.id === d.approved_pencil_id ? "Approved" : p.id === d.submitted_pencil_id && d.status === "pending_approval" ? "Submitted" : null;
                return (
                  <li key={p.id}>
                    <button onClick={() => setSelected(p.id)} className={`w-full rounded border p-2 text-left ${selected === p.id ? "border-primary bg-primary/5" : ""}`}>
                      <div className="flex justify-between gap-2"><span className="font-medium">{p.label}</span>{tag && <Badge variant="secondary">{tag}</Badge>}</div>
                      <div className="text-xs text-muted-foreground">{pi.dealType === "cash" ? `Cash due ${usd(pr.cashDue)}` : `${usd(pr.monthlyPayment)}/mo · ${pi.termMonths} mo · ${pi.dealType === "lease" ? `MF ${pi.moneyFactor}` : `${pi.aprPct}%`}`} · {usd(pi.cashDown)} down</div>
                    </button>
                  </li>
                );
              })}
              {!pencils.length && <li className="text-muted-foreground">None yet. Save the worksheet to create one.</li>}
            </ul>
            {selPencil && editable && <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => setI({ ...(selPencil.inputs as PencilInputs), trades: initial.trades })}>Load into worksheet</Button>}
          </section>
          <DavePanel dealId={d.id} editable={editable} hasPencil={pencils.length > 0} onDone={onRefresh} />
        </aside>
      </div>

      {/* Bottom action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 backdrop-blur md:left-60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 p-3">
          {editable && <Input placeholder="Pencil name (optional)" value={labelText} onChange={(e) => setLabel(e.target.value)} maxLength={60} className="h-9 w-48" aria-label="Pencil name" />}
          <Button disabled={!editable || errors.length > 0} onClick={save}>Save deal</Button>
          <Button variant="outline" onClick={printPencil}>Print pencil</Button>
          <Button variant="outline" disabled={!editable || !selPencil} onClick={() => selPencil && onSubmit(selPencil.id)} title={selPencil ? `Sends "${selPencil.label}"` : "Save or select a pencil first"}>Manager approval</Button>
          <Button variant="outline" disabled={d.status !== "approved"} onClick={() => onStatus("fi_handoff")} title="Hands the approved pencil to F&I. No credit application is sent.">F&amp;I handoff</Button>
          {(d.status === "approved" || d.status === "fi_handoff") && <Button variant="secondary" onClick={() => onStatus("sold")}>Mark sold</Button>}
          {!["sold", "lost"].includes(d.status) && <Button variant="ghost" onClick={() => onStatus("lost")}>Mark lost</Button>}
          <span className="ml-auto text-xs text-muted-foreground">Credit applications: switched off (no lender connected)</span>
        </div>
      </div>
    </>
  );
}

function DavePanel({ dealId, editable, hasPencil, onDone }: { dealId: string; editable: boolean; hasPencil: boolean; onDone: () => void }) {
  const ask = useServerFn(daveCreateScenarios);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<{ who: "you" | "dave"; text: string }[]>([]);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const q = text.trim(); setText(""); setBusy(true); setLog((l) => [...l, { who: "you", text: q }]);
    try {
      const res = await ask({ data: { dealId, request: q } });
      const lines = res.created.map((c) => `• ${c.label}: ${usd(c.monthlyPayment)}/mo`).join("\n");
      setLog((l) => [...l, { who: "dave", text: [res.reply, lines].filter(Boolean).join("\n") }]);
      if (res.created.length) onDone();
    } catch { setLog((l) => [...l, { who: "dave", text: "Something went wrong. Please try again." }]); }
    setBusy(false);
  }
  return (
    <section className="rounded-lg border bg-card p-3">
      <h2 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">D.A.I.V.E. · deal assistant</h2>
      <p className="mb-2 text-xs text-muted-foreground">Ask for alternative pencils. D.A.I.V.E. only changes term, down payment and an APR you name, saves them as new pencils, and never edits approved terms or claims lender approval.</p>
      <div className="mb-2 max-h-48 space-y-1 overflow-y-auto text-sm">
        {log.map((m, k) => <div key={k} className={`whitespace-pre-wrap rounded px-2 py-1 ${m.who === "dave" ? "bg-muted" : "text-right"}`}>{m.text}</div>)}
      </div>
      <form onSubmit={go} className="flex gap-2">
        <Input aria-label="Ask D.A.I.V.E." value={text} onChange={(e) => setText(e.target.value)} maxLength={500} disabled={!editable || !hasPencil || busy}
          placeholder={!editable ? "Locked while waiting or decided" : !hasPencil ? "Save a pencil first" : "60, 72, 84 months with $3,000 down"} />
        <Button type="submit" size="sm" disabled={!editable || !hasPencil || busy}>{busy ? "…" : "Ask"}</Button>
      </form>
    </section>
  );
}

function Trades({ dealershipId, dealId, editable, rows, onChange }: {
  dealershipId: string; dealId: string; editable: boolean; onChange: () => void;
  rows: { id: string; description: string; vin: string | null; mileage: number | null; acv: number | null; allowance: number; payoff: number; payoff_lender: string | null; payoff_good_through: string | null }[];
}) {
  const [open, setOpen] = useState(false);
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
    form.reset(); setOpen(false); onChange();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("deal_trades").delete().eq("id", id);
    if (error) toast.error(error.message); else onChange();
  }
  const total = rows.reduce((s, t) => s + Number(t.allowance) - Number(t.payoff), 0);
  return (
    <section className="rounded-lg border bg-card p-4 text-sm">
      <h2 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Trade-in, payoff & equity</h2>
      <ul className="mb-2 space-y-2">
        {rows.map((t) => {
          const eq = Number(t.allowance) - Number(t.payoff);
          return (
            <li key={t.id} className="rounded border p-2">
              <div className="flex justify-between"><b>{t.description}</b>{editable && <button className="text-xs text-destructive underline" onClick={() => remove(t.id)}>Remove</button>}</div>
              <div className="font-mono text-xs text-muted-foreground">{t.vin ?? "No VIN"} · {t.mileage?.toLocaleString() ?? "—"} mi</div>
              <dl className="mt-1 grid grid-cols-2 text-xs">
                <dt>ACV (appraisal)</dt><dd className="text-right">{t.acv != null ? usd(Number(t.acv)) : "—"}</dd>
                <dt>Allowance</dt><dd className="text-right">{usd(Number(t.allowance))}</dd>
                <dt>Payoff</dt><dd className="text-right">{usd(Number(t.payoff))}</dd>
                <dt className="font-semibold">Equity</dt><dd className={`text-right font-semibold ${eq < 0 ? "text-destructive" : ""}`}>{usd(eq)}</dd>
              </dl>
              {t.payoff_lender && <div className="text-xs">To {t.payoff_lender}{t.payoff_good_through ? `, good through ${t.payoff_good_through}` : " (no good-through date, verify)"}</div>}
            </li>
          );
        })}
        {!rows.length && <li className="text-muted-foreground">No trade-in.</li>}
      </ul>
      {rows.length > 0 && <div className={`mb-2 text-right font-semibold ${total < 0 ? "text-destructive" : ""}`}>Net equity {usd(total)}{total < 0 ? " (rolled into balance)" : ""}</div>}
      {editable && (open ? (
        <form onSubmit={add} className="grid grid-cols-2 gap-2">
          <Input name="desc" required placeholder="2019 Honda Accord EX" className="col-span-2" aria-label="Trade description" maxLength={200} />
          <Input name="vin" placeholder="VIN" maxLength={17} aria-label="Trade VIN" />
          <Input name="miles" type="number" min={0} placeholder="Mileage" aria-label="Trade mileage" />
          <Input name="acv" type="number" step="0.01" min={0} placeholder="ACV" aria-label="Appraised value" />
          <Input name="allow" type="number" step="0.01" min={0} placeholder="Allowance" aria-label="Trade allowance" required />
          <Input name="payoff" type="number" step="0.01" min={0} placeholder="Payoff" aria-label="Payoff amount" />
          <Input name="lender" placeholder="Payoff lender" aria-label="Payoff lender" />
          <Input name="thru" type="date" aria-label="Payoff good through" className="col-span-2" />
          <Button type="submit" size="sm">Add trade</Button><Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <p className="col-span-2 text-[11px] text-muted-foreground">Payoffs are entered from the customer's lender. No automatic payoff lookup is connected.</p>
        </form>
      ) : <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Add trade-in</Button>)}
    </section>
  );
}
