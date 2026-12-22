import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { networkDealer, networkDealerSave, networkRespond } from "@/lib/network/network.functions";
import { METHODS, answerSchema, capView, offerMath, usd, type Answer, type DealerSettings, type DealerView, type InboxRow } from "@/lib/network/network";

const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const METHOD_LABEL: Record<(typeof METHODS)[number], string> = { cash: "Cash", credit_union: "Credit union drafts", outside_lender: "Other outside lenders", dealer_financing: "Dealer-arranged financing" };
const STATUS: Record<string, string> = { sent: "Waiting for your answer", offered: "Offer sent", countered: "Counter sent", passed: "Passed", selected: "Shopper chose you", closed: "Closed" };
const num = (s: string) => { const v = Number(s); return s.trim() === "" || !Number.isFinite(v) ? null : v; };

/** One store's own marketplace page: participation, monthly limit and its own request inbox. Nothing from any other store is loaded. */
export function DealerNetwork({ dealershipId }: { dealershipId: string }) {
  const load = useServerFn(networkDealer), key = ["network", "dealer", dealershipId];
  const q = useQuery({ queryKey: key, queryFn: () => load({ data: { dealershipId } }), retry: false });
  const qc = useQueryClient(), refresh = () => void qc.invalidateQueries({ queryKey: key });
  if (q.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  if (q.error) return <p role="alert" className="text-sm text-destructive">Marketplace could not be loaded for this dealership.</p>;
  if (!q.data.ready || !q.data.dealer) return <div className="max-w-2xl space-y-2 rounded-lg border border-border p-4 text-sm">
    <p className="font-semibold">The DealerIQ Marketplace is not open yet.</p>
    <p className="text-muted-foreground">When it opens, a manager can choose to list this dealership's current public inventory for free and receive shopper requests here. Nothing is listed and no request is received until a manager turns it on. Your DealerIQ plan and tools do not change.</p>
  </div>;
  const d = q.data.dealer, cap = capView(d.cap, d.used);
  return <div className="space-y-8">
    <section aria-labelledby="nw-plan" className="max-w-2xl space-y-1">
      <h2 id="nw-plan" className="text-lg font-semibold">Free plan</h2>
      <p className="text-sm">{d.used} of {d.cap} shopper requests received this month · {cap.remaining} remaining. {d.listed} vehicles currently shown.</p>
      <p className="text-sm text-muted-foreground">{cap.full ? "New requests pause until next month. Requests you already received stay open to answer." : "Requests you already received always stay open to answer."} There is no charge and nothing upgrades automatically.</p>
    </section>
    <Settings dealershipId={dealershipId} d={d} onSaved={refresh} />
    <section aria-labelledby="nw-inbox" className="space-y-4">
      <h2 id="nw-inbox" className="text-lg font-semibold">Shopper requests</h2>
      {q.data.inbox.length === 0 ? <p className="text-sm text-muted-foreground">No requests yet.</p> : q.data.inbox.map((r) => <Row key={r.id} r={r} onDone={refresh} />)}
    </section>
  </div>;
}

function Settings({ dealershipId, d, onSaved }: { dealershipId: string; d: DealerView; onSaved: () => void }) {
  const save = useServerFn(networkDealerSave);
  const [s, setS] = useState<DealerSettings>({ participate: d.status === "active", consent: d.status === "active", acceptsRequests: d.accepts_requests, outsideFinancing: d.outside_financing, methods: d.methods, cuFriendly: d.cu_friendly, altFinancing: d.alt_financing });
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const check = (label: string, on: boolean, set: (v: boolean) => void) => <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={on} onChange={(e) => set(e.target.checked)} /><span>{label}</span></label>;
  async function submit() { setBusy(true); setError(null); try { await save({ data: { dealershipId, settings: s } }); toast.success(s.participate ? "Marketplace settings saved." : "This dealership is no longer shown."); onSaved(); } catch (e) { setError(e instanceof Error ? e.message : "Your marketplace settings could not be saved."); } finally { setBusy(false); } }
  return <section aria-labelledby="nw-set" className="max-w-2xl space-y-3">
    <h2 id="nw-set" className="text-lg font-semibold">Participation</h2>
    {check("Show this dealership's current public inventory in the DealerIQ Marketplace", s.participate, (v) => setS({ ...s, participate: v, consent: v ? s.consent : false }))}
    {s.participate && check("I am a manager of this dealership and confirm it is authorized to display this inventory. Only vehicles already marked available and visible to customers are shown. Turning this off removes them right away.", s.consent, (v) => setS({ ...s, consent: v }))}
    {s.participate && check("Accept shopper requests for our listed vehicles", s.acceptsRequests, (v) => setS({ ...s, acceptsRequests: v }))}
    <div className="max-w-xs"><Label htmlFor="nw-out">Outside financing accepted</Label><select id="nw-out" className={sel} value={s.outsideFinancing} onChange={(e) => setS({ ...s, outsideFinancing: e.target.value as DealerSettings["outsideFinancing"] })}><option value="unknown">Not stated</option><option value="yes">Yes</option><option value="no">No</option></select></div>
    <fieldset className="space-y-1"><legend className="text-sm font-medium">Payment methods accepted</legend>{METHODS.map((m) => <div key={m}>{check(METHOD_LABEL[m], s.methods.includes(m), (v) => setS({ ...s, methods: v ? [...s.methods, m] : s.methods.filter((x) => x !== m) }))}</div>)}</fieldset>
    {check("Credit union friendly", s.cuFriendly, (v) => setS({ ...s, cuFriendly: v }))}
    {check("We offer in-house or alternative financing (shown only to shoppers who ask to see it)", s.altFinancing, (v) => setS({ ...s, altFinancing: v }))}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button disabled={busy || (s.participate && !s.consent)} onClick={() => void submit()}>{busy ? "Saving…" : "Save marketplace settings"}</Button>
  </section>;
}

function Row({ r, onDone }: { r: InboxRow; onDone: () => void }) {
  const respond = useServerFn(networkRespond);
  const open = ["sent", "offered", "countered"].includes(r.status);
  const [f, setF] = useState({ price: "", fees: "", tax: "", protection: "", protectionPrice: "", down: String(r.down || ""), tradeAllowance: "", funding: (r.financing === "cash" ? "cash" : r.financing === "credit_union" ? "credit_union" : "dealer") as Answer["funding"], term: String(r.term ?? 60), apr: "", conditions: "", expiresOn: "", stock: "" });
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const answer = { price: num(f.price) ?? 0, fees: num(f.fees) ?? NaN, tax: num(f.tax) ?? NaN, protection: f.protection, protectionPrice: num(f.protectionPrice) ?? 0, down: num(f.down) ?? 0, tradeAllowance: num(f.tradeAllowance), funding: f.funding,
    term: f.funding === "dealer" ? num(f.term) : null, apr: f.funding === "dealer" ? num(f.apr) : null, conditions: f.conditions, expiresOn: f.expiresOn, stock: f.stock };
  const parsed = answerSchema.safeParse(answer);
  const otd = parsed.success ? parsed.data.price + parsed.data.fees + parsed.data.tax + parsed.data.protectionPrice : null;
  const math = parsed.success && otd !== null ? offerMath({ otd, down: parsed.data.down, trade_allowance: parsed.data.tradeAllowance, funding: parsed.data.funding, term: parsed.data.term, apr: parsed.data.apr }) : null;
  async function go(action: "offer" | "counter" | "pass") {
    setBusy(true); setError(null);
    try {
      if (action === "pass") await respond({ data: { id: r.id, action } });
      else { if (!parsed.success) { setError("Enter the price, fees, taxes and an expiration date. Dealer financing also needs the APR and term."); return; } await respond({ data: { id: r.id, action, answer: parsed.data } }); }
      toast.success(action === "pass" ? "Passed." : "Sent to the shopper's garage."); onDone();
    } catch (e) { setError(e instanceof Error ? e.message : "Your answer could not be saved."); } finally { setBusy(false); }
  }
  const field = (id: keyof typeof f, label: string, mode: "decimal" | "text" = "decimal") => <div><Label htmlFor={`${r.id}-${id}`}>{label}</Label><Input id={`${r.id}-${id}`} inputMode={mode} value={f[id]} onChange={set(id)} /></div>;
  const last = r.offers[0];
  return <article aria-label={`Request for ${r.title}`} className="space-y-3 rounded-lg border border-border p-4 text-sm">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><p className="min-w-0 text-base font-semibold">{r.title}{r.stock ? ` · Stock ${r.stock}` : ""}</p><span className="shrink-0 font-medium">{STATUS[r.status] ?? r.status}</span></div>
    <p className="text-muted-foreground">{r.vin ? `VIN ${r.vin} · ` : ""}Received {new Date(r.created_at).toLocaleDateString()}</p>
    <p>Shopper's plan: {r.financing.replace("_", " ")} · buying {r.timing.replace("_", " ")}{r.term ? ` · ${r.term} months` : ""} · {usd(r.down)} down{r.budget_payment !== null ? ` · budget ${usd(r.budget_payment)}/mo` : ""}.{r.trade ? ` Trade as described by the shopper: ${[r.trade.year, r.trade.make, r.trade.model].filter(Boolean).join(" ")}${typeof r.trade.payoff === "number" ? `, about ${usd(r.trade.payoff)} owed` : ""} (not verified).` : ""}</p>
    {r.contact ? <p className="rounded-md bg-muted p-2">Shared by the shopper with your dealership: <span className="font-medium">{r.contact.name ?? "Name not given"}</span> · {r.contact.email}. No lead, appointment or message was created for you.</p>
      : <p className="text-muted-foreground">The shopper's name and contact details are not shared unless they choose your offer.</p>}
    {last && <p>Your latest answer: {usd(last.otd)} out the door, good through {last.expires_on}{last.expired ? " (expired)" : ""}.</p>}
    {open && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void go("offer"); }}>
      <div className="grid gap-3 sm:grid-cols-3">
        {field("price", "Selling price")}{field("fees", "Fees")}{field("tax", "Taxes")}
        {field("protection", "Protection product (optional)", "text")}{field("protectionPrice", "Protection price")}{field("down", "Money down")}
        {field("tradeAllowance", "Trade allowance (optional)")}
        <div><Label htmlFor={`${r.id}-funding`}>Paid with</Label><select id={`${r.id}-funding`} className={sel} value={f.funding} onChange={(e) => setF({ ...f, funding: e.target.value as Answer["funding"] })}><option value="dealer">Dealer-arranged financing</option><option value="cash">Cash accepted</option><option value="credit_union">Credit union funding accepted</option><option value="outside_lender">Other outside lender accepted</option></select></div>
        {f.funding === "dealer" && field("apr", "APR %")}{f.funding === "dealer" && field("term", "Term (months)")}
        <div><Label htmlFor={`${r.id}-exp`}>Good through</Label><Input id={`${r.id}-exp`} type="date" value={f.expiresOn} onChange={set("expiresOn")} /></div>
        {field("stock", "Counter with stock # (optional)", "text")}
      </div>
      <div><Label htmlFor={`${r.id}-cond`}>Conditions</Label><Textarea id={`${r.id}-cond`} rows={2} value={f.conditions} onChange={set("conditions")} /></div>
      {otd !== null && math && <p role="status">Out-the-door total {usd(otd)}{math.payment !== null ? ` · ${usd(math.payment)}/mo · total cost ${usd(math.totalCost)}` : ` · amount due ${usd(math.due)}`}. Calculated from your figures; the shopper sees the same numbers.</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>Send offer</Button><Button type="button" variant="outline" disabled={busy} onClick={() => void go("counter")}>Send as counter</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => void go("pass")}>Pass</Button></div>
    </form>}
  </article>;
}
