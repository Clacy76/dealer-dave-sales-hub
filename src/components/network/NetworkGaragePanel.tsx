import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { networkAltDealers, networkRequests, networkSelect, networkSend, networkWithdraw } from "@/lib/network/network.functions";
import { MAX_REQUEST_CARS, REQUEST_TERMS, compareOffers, refusalText, requestEstimate, usd, type Offer, type RequestPrefs, type SendResult, type ShopperRequest } from "@/lib/network/network";
import type { GarageCard } from "@/lib/garage/garage";

const sel = "h-11 w-full rounded-md border border-input bg-background px-3 text-base";
const numOrNull = (s: string) => { const v = Number(s); return s.trim() === "" || !Number.isFinite(v) || v < 0 ? null : v; };
const FUNDING: Record<Offer["funding"], string> = { dealer: "Dealer-arranged financing", cash: "Cash", credit_union: "Your credit union", outside_lender: "Your own lender" };
const newKey = () => `req-${crypto.randomUUID()}`;

/**
 * Bid for My Business, inside My Garage. Renders nothing until the network is released. The shopper picks saved, available cars and
 * confirms an anonymous request; only the stores that list those cars receive it. Private notes are never read here.
 */
export function NetworkGaragePanel({ cards, userId }: { cards: GarageCard[]; userId: string | null }) {
  const list = useServerFn(networkRequests), send = useServerFn(networkSend), choose = useServerFn(networkSelect), withdraw = useServerFn(networkWithdraw), alt = useServerFn(networkAltDealers);
  const qc = useQueryClient(), key = ["network", "requests", userId];
  const q = useQuery({ queryKey: key, queryFn: () => list({ data: {} }), enabled: !!userId, retry: false, staleTime: 30_000 });
  const [open, setOpen] = useState(false), [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [result, setResult] = useState<SendResult | null>(null);
  const [financing, setFinancing] = useState<RequestPrefs["financing"]>("undecided"), [timing, setTiming] = useState<RequestPrefs["timing"]>("this_month"), [term, setTerm] = useState("60");
  const [down, setDown] = useState(""), [budget, setBudget] = useState(""), [apr, setApr] = useState(""), [trade, setTrade] = useState({ year: "", make: "", model: "", payoff: "" });
  const [altOk, setAltOk] = useState(false), [altList, setAltList] = useState<string[] | null>(null), [confirm, setConfirm] = useState(false);
  const idem = useRef(newKey());
  if (!q.data?.ready) return null;
  const eligible = cards.filter((c) => c.state === "available");
  const termN = financing === "cash" ? null : Number(term), downN = numOrNull(down) ?? 0;
  const toggle = (t: string) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : p.length >= MAX_REQUEST_CARS ? p : [...p, t]));
  const title = (t: string) => cards.find((c) => c.token === t)?.title ?? "Vehicle";
  async function showAlt(on: boolean) { setAltOk(on); if (on && altList === null) { try { setAltList((await alt({ data: {} })).dealers); } catch { setAltList([]); } } }
  async function submit() {
    setBusy(true); setError(null);
    const hasTrade = trade.make.trim() || trade.model.trim() || trade.year.trim();
    try {
      const r = await send({ data: { key: idem.current, tokens: picked, confirm: true, prefs: { financing, timing, term: termN === 48 || termN === 60 || termN === 72 ? termN : null, down: downN, budgetPayment: numOrNull(budget), altOk,
        trade: hasTrade ? { year: numOrNull(trade.year), make: trade.make.trim(), model: trade.model.trim(), payoff: numOrNull(trade.payoff) } : null } } });
      setResult(r);
      if (r.request) { idem.current = newKey(); setOpen(false); setPicked([]); setConfirm(false); toast.success("Your request was sent."); void qc.invalidateQueries({ queryKey: key }); }
    } catch (e) { setError(e instanceof Error ? e.message : "Your request could not be sent. Please try again."); }
    finally { setBusy(false); }
  }
  const act = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); setError(null); try { await f(); toast.success(ok); void qc.invalidateQueries({ queryKey: key }); } catch (e) { setError(e instanceof Error ? e.message : "Please try again."); } finally { setBusy(false); } };

  return <section lang="en" aria-labelledby="network-bid" className="mt-6 space-y-4 rounded-xl border border-border bg-card p-4">
    <div>
      <h2 id="network-bid" className="font-display text-xl font-bold">Bid for My Business</h2>
      <p className="mt-1 text-sm text-muted-foreground">Ask the dealerships that list your saved cars for their best out-the-door offer. Your name, email and phone are not sent. You decide later whether to share them with one dealership.</p>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {result && <ul className="space-y-1 text-sm">{result.results.map((r) => <li key={r.token}><span className="font-medium">{title(r.token)}:</span> {r.sent ? "Sent to its dealership." : refusalText(r.reason)}</li>)}</ul>}
    {!open ? <Button className="min-h-11 w-full" disabled={eligible.length === 0} onClick={() => { setOpen(true); setResult(null); }}>{eligible.length === 0 ? "Save an available car to start" : "Start a request"}</Button> : <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <fieldset className="space-y-2"><legend className="text-sm font-semibold">Cars to include (up to {MAX_REQUEST_CARS})</legend>
        {eligible.map((c) => { const est = picked.includes(c.token) ? requestEstimate(c.price, downN, termN, numOrNull(apr)) : null; return <div key={c.token}>
          <label className="flex min-h-11 items-center gap-3 text-base"><input type="checkbox" className="size-5" checked={picked.includes(c.token)} onChange={() => toggle(c.token)} /><span>{c.title}{c.dealer ? <span className="text-muted-foreground"> · {c.dealer}</span> : null}</span></label>
          {est && <p className="ms-8 text-sm text-muted-foreground">About {usd(est.payment)}/mo at your example rate, before taxes and fees. Your own estimate, not an offer or an approval.</p>}
        </div>; })}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="nw-fin">How you plan to pay</Label><select id="nw-fin" className={sel} value={financing} onChange={(e) => setFinancing(e.target.value as RequestPrefs["financing"])}><option value="undecided">Not sure yet</option><option value="cash">Cash</option><option value="credit_union">My credit union or own lender</option><option value="dealer">Dealer-arranged financing</option></select></div>
        <div><Label htmlFor="nw-time">When you plan to buy</Label><select id="nw-time" className={sel} value={timing} onChange={(e) => setTiming(e.target.value as RequestPrefs["timing"])}><option value="this_week">This week</option><option value="this_month">This month</option><option value="later">Later</option></select></div>
        {financing !== "cash" && <div><Label htmlFor="nw-term">Loan length</Label><select id="nw-term" className={sel} value={term} onChange={(e) => setTerm(e.target.value)}>{REQUEST_TERMS.map((t) => <option key={t} value={t}>{t} months</option>)}</select></div>}
        <div><Label htmlFor="nw-down">Money down</Label><Input id="nw-down" inputMode="decimal" className="h-11 text-base" value={down} onChange={(e) => setDown(e.target.value)} /></div>
        {financing !== "cash" && <div><Label htmlFor="nw-budget">Monthly budget (optional)</Label><Input id="nw-budget" inputMode="decimal" className="h-11 text-base" value={budget} onChange={(e) => setBudget(e.target.value)} /></div>}
        {financing !== "cash" && <div><Label htmlFor="nw-apr">Example rate % for your own estimate (optional)</Label><Input id="nw-apr" inputMode="decimal" className="h-11 text-base" value={apr} onChange={(e) => setApr(e.target.value)} /></div>}
      </div>
      <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="text-sm font-semibold">Trade-in (optional, as you describe it)</legend>
        <div><Label htmlFor="nw-ty">Trade year</Label><Input id="nw-ty" inputMode="numeric" className="h-11 text-base" value={trade.year} onChange={(e) => setTrade({ ...trade, year: e.target.value })} /></div>
        <div><Label htmlFor="nw-tm">Trade make</Label><Input id="nw-tm" className="h-11 text-base" value={trade.make} onChange={(e) => setTrade({ ...trade, make: e.target.value })} /></div>
        <div><Label htmlFor="nw-tmo">Trade model</Label><Input id="nw-tmo" className="h-11 text-base" value={trade.model} onChange={(e) => setTrade({ ...trade, model: e.target.value })} /></div>
        <div><Label htmlFor="nw-tp">Approximate payoff</Label><Input id="nw-tp" inputMode="decimal" className="h-11 text-base" value={trade.payoff} onChange={(e) => setTrade({ ...trade, payoff: e.target.value })} /></div>
      </fieldset>
      <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5" checked={altOk} onChange={(e) => void showAlt(e.target.checked)} /><span>Also show me dealerships that offer in-house or alternative financing. This is your choice; nothing about your credit is used.</span></label>
      {altOk && altList && <p className="text-sm">{altList.length ? `Dealerships that say they offer this: ${altList.join(", ")}.` : "No participating dealership lists this yet."}</p>}
      <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /><span>Send this request, without my name, email or phone, to the dealerships that list the cars I picked.</span></label>
      <div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" className="min-h-11" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" className="min-h-11" disabled={busy || !confirm || picked.length === 0}>{busy ? "Sending…" : "Send my request"}</Button></div>
    </form>}
    {q.data.requests.map((r) => <RequestCard key={r.id} request={r} busy={busy} onChoose={(offer) => act(() => choose({ data: { offer, share: true } }), "Offer chosen.")} onWithdraw={() => act(() => withdraw({ data: { request: r.id } }), "Request withdrawn.")} />)}
  </section>;
}

function RequestCard({ request: r, busy, onChoose, onWithdraw }: { request: ShopperRequest; busy: boolean; onChoose: (offer: string) => void; onWithdraw: () => void }) {
  const [share, setShare] = useState<string | null>(null);
  const answered = compareOffers(r.rows.flatMap((x) => (x.offer && x.status !== "passed" ? [{ ...x, offer: x.offer }] : [])), r.budget_payment);
  const waiting = r.rows.filter((x) => !x.offer && x.status === "sent"), passed = r.rows.filter((x) => x.status === "passed");
  const chosen = r.rows.find((x) => x.status === "selected");
  return <article className="space-y-3 border-t border-border pt-4">
    <h3 className="font-semibold">Request from {new Date(r.created_at).toLocaleDateString()} · {r.status === "open" ? "Open" : r.status === "selected" ? "Offer chosen" : r.status === "expired" ? "Expired" : "Withdrawn"}</h3>
    {chosen && <p className="text-sm">You chose {chosen.dealer}. They can now see your name and email. No appointment was made and no message was sent for you.</p>}
    {answered.length > 1 && r.status === "open" && <p className="text-sm text-muted-foreground">Listed by total cost, lowest first. Each dealership sees only its own offer.</p>}
    {answered.map((x) => { const o = x.offer, m = x.math; return <div key={x.id} className="space-y-2 rounded-lg border border-border p-3 text-sm">
      <p className="text-base font-semibold">{x.dealer} · {o.title}{o.stock ? ` (Stock ${o.stock})` : ""}</p>
      {o.kind === "counter" && <p>This dealership answered with a different proposal.</p>}
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
        <dt>Price</dt><dd>{usd(o.price)}</dd><dt>Fees</dt><dd>{usd(o.fees)}</dd><dt>Taxes</dt><dd>{usd(o.tax)}</dd>
        {o.protection && <><dt>{o.protection}</dt><dd>{usd(o.protection_price)}</dd></>}
        <dt className="font-semibold">Out-the-door total</dt><dd className="font-semibold">{usd(o.otd)}</dd>
        <dt>Money down</dt><dd>{usd(o.down)}</dd>
        {o.trade_allowance !== null && <><dt>Trade-in allowance</dt><dd>{usd(o.trade_allowance)}</dd></>}
        <dt>Paying with</dt><dd>{FUNDING[o.funding]}</dd>
        {m.payment !== null && o.apr !== null && o.term !== null && <><dt>Rate and length</dt><dd>{o.apr}% APR · {o.term} months</dd><dt>Monthly payment</dt><dd>{usd(m.payment)}</dd><dt>Total interest</dt><dd>{usd(m.interest ?? 0)}</dd></>}
        <dt className="font-semibold">Total cost</dt><dd className="font-semibold">{usd(m.totalCost)}</dd>
      </dl>
      {m.beforeOwnLender && <p className="text-muted-foreground">Total cost is before any interest from your own lender.</p>}
      {m.payment !== null && <p className="text-muted-foreground">With approved credit; subject to lender approval. Not a credit decision.</p>}
      {x.fits !== null && <p>{x.fits ? "Within your monthly budget." : "Above your monthly budget."}</p>}
      {o.conditions && <p>Conditions: {o.conditions}</p>}
      <p>{o.expired ? "This offer has expired." : `Good through ${o.expires_on}.`}</p>
      {r.status === "open" && !o.expired && <>
        <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-0.5 size-5" checked={share === o.id} onChange={(e) => setShare(e.target.checked ? o.id : null)} /><span>Share my name and email with {x.dealer} so they can complete this offer.</span></label>
        <Button className="min-h-11 w-full" disabled={busy || share !== o.id} onClick={() => onChoose(o.id)}>Choose {x.dealer}</Button>
      </>}
    </div>; })}
    {waiting.length > 0 && <p className="text-sm text-muted-foreground">Waiting to hear from: {waiting.map((x) => `${x.dealer} (${x.title})`).join(", ")}.</p>}
    {passed.length > 0 && <p className="text-sm text-muted-foreground">Passed: {passed.map((x) => x.dealer).join(", ")}.</p>}
    {r.status === "open" && <Button variant="outline" className="min-h-11" disabled={busy} onClick={onWithdraw}>Withdraw this request</Button>}
  </article>;
}
