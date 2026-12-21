import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { appraisalDeskAct, appraisalDeskCases } from "@/lib/dave/appraisal.functions";
import { APPRAISAL_INTENTS, OFFER_TYPES, comfortLabel, draftErrors, introAllowed, type AppraisalCase, type AppraisalRequest, type DeskAction, type OfferType } from "@/lib/dave/appraisal";
import { money } from "@/lib/dave/trade-up";

export type DeskApi = {
  cases: (a: { data: { dealershipId: string; conversationIds: string[] } }) => Promise<{ ready: boolean; cases: { conversationId: string; case: AppraisalCase }[] }>;
  act: (a: { data: { id: string; action: DeskAction } }) => Promise<AppraisalCase>;
  /** Saves one private photo in the store's restricted folder and returns its path. */
  upload: (dealershipId: string, caseId: string, file: File) => Promise<string>;
};
async function uploadPrivate(dealershipId: string, caseId: string, file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Use a JPEG or PNG up to 5 MB.");
  const path = `${dealershipId}/appraisals/${caseId}/${crypto.randomUUID()}.${file.type === "image/png" ? "png" : "jpg"}`;
  const { error } = await supabase.storage.from("vehicle-photos").upload(path, file, { contentType: file.type });
  if (error) throw new Error("The photo could not be saved.");
  return path;
}
const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const amt = (n: number | null) => (n === null ? "Not given" : money(n));
const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const FIT = { fits: ["Fits", "bg-success text-success-foreground"], above: ["Above budget", "bg-destructive text-destructive-foreground"], need_info: ["Need more info", "bg-warning text-warning-foreground"] } as const;
const PROPOSAL = { held: "On hold — the customer cannot see it", approved: "Approved — shown to the customer", no_fit: "Marked as not a fit — nothing shown", escalated: "Escalated to desk / finance — nothing shown" } as const;

/** Manager desk for one "offer while I wait" request. Everything here is internal until the manager releases or approves it on purpose. */
export function AppraisalDeskCard({ request: r, conversationId, dealershipId, userId, people, api }: { request: AppraisalRequest; conversationId: string; dealershipId: string; userId: string; people: { user_id: string; name: string }[]; api?: DeskApi }) {
  const real: DeskApi = { cases: useServerFn(appraisalDeskCases), act: useServerFn(appraisalDeskAct), upload: uploadPrivate };
  const call = api ?? real;
  const [ready, setReady] = useState<boolean | null>(null), [c, setC] = useState<AppraisalCase | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [confirmRelease, setConfirmRelease] = useState(false);
  const [d, setD] = useState({ amount: "", type: "" as OfferType | "", conditions: "", expiresOn: "", notes: "" });
  const [w, setW] = useState({ stock: "", discount: "", down: "", tax: "", fees: "", apr: "", term: "", payoff: "" });
  useEffect(() => { let live = true; call.cases({ data: { dealershipId, conversationIds: [conversationId] } }).then(x => { if (!live) return; setReady(x.ready); const k = x.cases[0]?.case ?? null; setC(k); if (k) setD({ amount: k.draft.amount === null ? "" : String(k.draft.amount), type: k.draft.type, conditions: k.draft.conditions, expiresOn: k.draft.expiresOn, notes: k.notes }); }).catch(() => { if (live) setReady(false); }); return () => { live = false; }; }, [conversationId, dealershipId]);
  async function act(...actions: DeskAction[]) {
    if (!c) return; setError(""); setBusy(true);
    try { let next = c; for (const action of actions) { next = await call.act({ data: { id: c.id, action } }); setC(next); } }
    catch (e) { setError(e instanceof Error ? e.message : "That did not save. Try again."); } finally { setBusy(false); }
  }
  const draft = { amount: num(d.amount), type: d.type, conditions: d.conditions, expiresOn: d.expiresOn };
  const save: DeskAction = { do: "save", draft, notes: d.notes };
  const work: DeskAction = { do: "work", stock: w.stock.trim(), input: { discount: num(w.discount) ?? 0, down: num(w.down) ?? 0, tax: num(w.tax), fees: num(w.fees), apr: num(w.apr), term: num(w.term), payoff: num(w.payoff) } };
  const mine = c?.claimedBy === userId, p = c?.proposal ?? null, b = r.budget;
  const row = (k: string, v: string) => <div className="flex flex-wrap justify-between gap-x-3 border-b border-border/60 py-1"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>;
  const inp = (k: keyof typeof w, label: string, extra: React.ComponentProps<typeof Input> = { type: "number", min: 0, step: "0.01" }) => <label className="block min-w-0 text-xs">{label}<Input aria-label={label} className="h-9" value={w[k]} onChange={e => setW(x => ({ ...x, [k]: e.target.value }))} {...extra} /></label>;
  return (
    <section aria-label="Service appraisal request" className="rounded-lg border-2 border-primary bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold">Offer while I wait</h3>
        <span className="rounded-full bg-warning px-2 py-0.5 text-xs font-bold uppercase text-warning-foreground">{c?.status === "released" ? "Offer released" : c?.claimedBy ? "Claimed" : "Needs appraisal"}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">The customer asked for an appraisal offer from a service sign, with consent. Details are customer-reported and unverified. No amount was promised and no appointment was made.</p>
      <dl className="mt-2 grid gap-x-6 sm:grid-cols-2"><div>
        {row("Wants to", APPRAISAL_INTENTS.find(x => x[0] === r.intent)?.[1] ?? r.intent)}{row("Vehicle (stated)", [r.vehicle.year, r.vehicle.make, r.vehicle.model].filter(Boolean).join(" ") || "Not given")}{r.vehicle.vin && row("VIN (stated)", r.vehicle.vin)}{r.roRef && row("Repair order (stated)", r.roRef)}
        {row("Miles / condition", `${r.vehicle.miles === null ? "Not given" : r.vehicle.miles.toLocaleString()} / ${r.vehicle.condition ? r.vehicle.condition.replace("_", " ") : "not given"}`)}{r.location && row("Waiting", r.location)}
      </div><div>
        {b ? <>{row("Payment now (stated)", amt(b.payment))}{row("Payoff (stated)", amt(b.payoff))}{row("Months left (stated)", b.remainingTerm === null ? "Not given" : String(b.remainingTerm))}{row("Upgrade worthwhile at", comfortLabel(b.comfort))}</> : row("Upgrade budget", r.intent === "sell" ? "Sell only — not asked" : "Skipped by customer")}
        {row("Salesperson introduction", introAllowed({ request: r }) ? "Customer said OK" : "Not unless the customer asks")}
      </div></dl>
      {ready === false && <p role="status" className="mt-2 rounded-md border p-2">Claiming, private photos and releasing an offer into the customer’s chat are not switched on yet. Appraise the vehicle and give the offer in person; nothing is shown to the customer from here.</p>}
      {ready && !c && <p role="status" className="mt-2">No desk record was opened for this request. Give the offer in person.</p>}
      {c && <div className="mt-3 space-y-3">
        {!c.claimedBy && <Button size="sm" disabled={busy} onClick={() => void act({ do: "claim" })}>Claim this appraisal</Button>}
        {c.claimedBy && !mine && <p role="status">Claimed by {people.find(x => x.user_id === c.claimedBy)?.name ?? "another manager"}.</p>}
        {mine && <>
          <fieldset disabled={busy} className="grid grid-cols-2 gap-2 rounded-md border p-2 sm:grid-cols-4"><legend className="px-1 text-xs font-semibold">Appraisal offer (draft — private until released)</legend>
            <label className="block text-xs">Offer amount ($)<Input aria-label="Offer amount ($)" className="h-9" type="number" min={0} step="0.01" value={d.amount} onChange={e => setD(x => ({ ...x, amount: e.target.value }))} /></label>
            <label className="block text-xs">Offer type<select aria-label="Offer type" className={sel} value={d.type} onChange={e => setD(x => ({ ...x, type: e.target.value as OfferType | "" }))}><option value="">Choose…</option>{OFFER_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="block text-xs">Expires (optional)<Input aria-label="Expires (optional)" className="h-9" type="date" value={d.expiresOn} onChange={e => setD(x => ({ ...x, expiresOn: e.target.value }))} /></label>
            <label className="block text-xs">Private photo<input aria-label="Private photo" type="file" accept="image/jpeg,image/png" className="mt-1 block w-full text-xs" onChange={e => { const file = e.target.files?.[0]; if (file) { setBusy(true); call.upload(dealershipId, c.id, file).then(path => act({ do: "photo", path })).catch(x => setError(x instanceof Error ? x.message : "The photo could not be saved.")).finally(() => setBusy(false)); } }} /></label>
            <label className="col-span-2 block text-xs sm:col-span-4">Conditions shown to the customer (optional)<Input aria-label="Conditions shown to the customer (optional)" className="h-9" maxLength={300} value={d.conditions} onChange={e => setD(x => ({ ...x, conditions: e.target.value }))} /></label>
            <label className="col-span-2 block text-xs sm:col-span-4">Private notes (never shown to the customer)<Input aria-label="Private notes (never shown to the customer)" className="h-9" maxLength={2000} value={d.notes} onChange={e => setD(x => ({ ...x, notes: e.target.value }))} /></label>
            <p className="col-span-2 text-xs text-muted-foreground sm:col-span-4">{c.photos.length} private photo{c.photos.length === 1 ? "" : "s"} saved. Photos and notes stay with the dealership.</p>
            <label className="col-span-2 flex items-start gap-2 text-xs sm:col-span-4"><input type="checkbox" checked={confirmRelease} onChange={e => setConfirmRelease(e.target.checked)} />Show this exact amount, type, conditions and expiry to the customer in their chat. It is separate from payoff, equity, payments and financing.</label>
            <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-4"><Button type="button" size="sm" variant="outline" onClick={() => void act(save)}>Save draft</Button><Button type="button" size="sm" disabled={!confirmRelease || draftErrors(draft, new Date().toISOString().slice(0, 10)).length > 0} onClick={() => void act(save, { do: "release" }).then(() => setConfirmRelease(false))}>{c.released ? "Release updated offer" : "Release offer to customer"}</Button></div>
          </fieldset>
          {c.released && <p role="status" className="font-medium">Released to the customer: {money(c.released.amount)} · {OFFER_TYPES.find(x => x[0] === c.released?.type)?.[1]}{c.released.expiresOn ? ` · good through ${c.released.expiresOn}` : ""}.</p>}
          {r.intent !== "sell" && <fieldset disabled={busy} className="grid grid-cols-2 gap-2 rounded-md border p-2 sm:grid-cols-4"><legend className="px-1 text-xs font-semibold">Upgrade worksheet (internal — held until you approve it)</legend>
            {inp("stock", "Stock number of the car", { maxLength: 40 })}{inp("discount", "Approved discount ($)")}{inp("down", "Down payment ($)")}{inp("payoff", "Verified payoff ($)")}
            {inp("tax", "Taxes ($)")}{inp("fees", "Fees ($)")}{inp("apr", "APR (%)", { type: "number", min: 0, max: 36, step: "0.01" })}{inp("term", "Term (months)", { type: "number", min: 1, max: 96 })}
            <p className="col-span-2 text-xs text-muted-foreground sm:col-span-4">Uses your appraisal amount as the trade value. Nothing is discounted, extended or shown automatically; approve a discount or try a comparable car by changing the fields and recalculating.</p>
            <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-4"><Button type="button" size="sm" variant="outline" onClick={() => void act(save, work)}>{p ? "Recalculate" : "Work the numbers"}</Button>{p && <><Button type="button" size="sm" disabled={p.status === "approved"} onClick={() => void act({ do: "decide", action: "approve" })}>Approve for the customer to see</Button><Button type="button" size="sm" variant="outline" onClick={() => void act({ do: "decide", action: "escalate" })}>Escalate to desk / finance</Button><Button type="button" size="sm" variant="outline" onClick={() => void act({ do: "decide", action: "no_fit" })}>Doesn’t fit</Button></>}</div>
            {p && <div aria-label="Budget fit" className="col-span-2 sm:col-span-4"><p><span className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${FIT[p.fit.status][1]}`}>{FIT[p.fit.status][0]}{p.fit.status === "above" ? ` by ${money(p.fit.gap)}/mo` : ""}</span> <span className="font-medium">{PROPOSAL[p.status]}.</span></p>
              <p className="mt-1">{p.fit.reason} {p.vehicle ? `${p.vehicle.title} (stock ${p.vehicle.stock ?? "—"}) at ${money(p.vehicle.price)}${p.discount ? ` less ${money(p.discount)}` : ""}.` : "No car selected."} {p.monthly === null ? "No payment calculated." : `${money(p.monthly)}/mo for ${p.term} months at ${p.apr}% · total ${amt(p.totalOfPayments)} · financed ${amt(p.financed)}.`} {p.equity === null ? "Equity unknown (payoff not entered)." : `${p.equity < 0 ? "Owed beyond the offer" : "Equity"} ${money(Math.abs(p.equity))}.`} {p.note}</p></div>}
          </fieldset>}
          <label className="block text-xs">Salesperson for after the appraisal<select aria-label="Salesperson for after the appraisal" className={sel} disabled={busy} value={c.repId ?? ""} onChange={e => void act({ do: "rep", repId: e.target.value || null })}><option value="">None</option>{people.map(x => <option key={x.user_id} value={x.user_id}>{x.name}</option>)}</select><span className="mt-1 block text-muted-foreground">{introAllowed(c) ? "The customer said an introduction is OK." : "Internal only: no introduction, outreach or appointment unless the customer asks."}</span></label>
        </>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </div>}
    </section>
  );
}
