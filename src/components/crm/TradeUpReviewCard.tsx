import { money, type TradeUpSummary } from "@/lib/dave/trade-up";
import { budgetFit, comfortLabel, comfortMax } from "@/lib/dave/appraisal";

const KIND: Record<TradeUpSummary["result"]["kind"], string> = {
  none: "No payment was shown to the shopper",
  excluding_trade: "Shown without the trade (value or payoff unknown)",
  excluding_unknowns: "Shown without unknown taxes or fees",
  all_in: "Shown with the shopper's own trade estimate",
};
const amt = (n: number | null) => (n === null ? "Not given" : money(n));

/** Read-only summary the shopper chose to share from a service sign. Every figure is the shopper's own until staff verify it. */
export function TradeUpReviewCard({ summary: s }: { summary: TradeUpSummary }) {
  const c = s.current, a = s.assumptions, r = s.result;
  const row = (k: string, v: string) => <div className="flex flex-wrap justify-between gap-x-3 border-b border-border/60 py-1"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>;
  return (
    <section aria-label="Service trade-up summary" className="rounded-lg border-2 border-primary bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold">Service trade-up</h3>
        <span className="rounded-full bg-warning px-2 py-0.5 text-xs font-bold uppercase text-warning-foreground">Needs manager review</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Shared by the shopper with consent from a service sign. Figures are customer-entered illustrations, not verified, not a quote and not an approval. Nothing was sent to the customer and no appointment was promised.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <dl><p className="font-semibold">Customer's current car</p>
          {row("Vehicle", [c.year, c.make, c.model].filter(Boolean).join(" ") || "Not given")}{c.vin && row("VIN (customer-entered)", c.vin)}{row("Miles", c.miles === null ? "Not given" : c.miles.toLocaleString())}{row("Condition (stated)", c.condition ? c.condition.replace("_", " ") : "Not given")}
          {row("Payoff (stated)", amt(c.payoff))}{row("Payment (stated)", amt(c.payment))}{row("Months left (stated)", c.remainingTerm === null ? "Not given" : String(c.remainingTerm))}
          {c.comfort && row("Upgrade worthwhile at (stated)", comfortLabel(c.comfort))}
          {c.improve && <p className="mt-1 break-words"><span className="text-muted-foreground">Wants to improve: </span>{c.improve}</p>}
        </dl>
        <dl><p className="font-semibold">Selected car</p>
          {row("Vehicle", s.vehicle.title)}{row("Stock", s.vehicle.stock ?? "—")}{row("VIN", s.vehicle.vin ?? "—")}{row("Listed price", amt(s.vehicle.price))}
          {r.rebate ? row("Approved offer applied", `−${money(r.rebate)}`) : null}
          {row("Down / taxes / fees", `${amt(a.down)} / ${amt(a.tax)} / ${amt(a.fees)}`)}{row("Trade value (customer estimate)", amt(a.tradeValue))}
          {row(r.equity !== null && r.equity < 0 ? "Owed beyond trade value" : "Equity (estimate)", r.equity === null ? "Unknown — not assumed" : money(Math.abs(r.equity)))}
          {row("APR / term assumed", `${a.apr === null ? "—" : `${a.apr}%`} / ${a.term === null ? "—" : `${a.term} mo`}`)}
          {row("Illustrated monthly", r.monthly === null ? "None shown" : `${money(r.monthly)}/mo`)}{row("Amount financed", amt(r.financed))}
        </dl>
      </div>
      <p className="mt-2 font-medium">{KIND[r.kind]}.</p>
      {c.comfort && <p className="mt-1"><span className="font-semibold">Internal fit read: </span>{r.kind === "all_in" ? budgetFit(comfortMax(c.payment, c.comfort), r.monthly).reason : "Need more info — the illustration is not all-in until the appraisal, payoff, taxes and fees are confirmed."}</p>}
      {s.missing.length > 0 && <p className="mt-1"><span className="font-semibold">Missing: </span>{s.missing.join("; ")}.</p>}
      {s.offers.length > 0 && <p className="mt-1"><span className="font-semibold">Dealer offers: </span>{s.offers.map((o) => `${o.title} (${o.status === "applied" ? "applied" : o.status === "review" ? "for review, not applied" : "service offer"})`).join("; ")}.</p>}
      <div className="mt-2"><p className="font-semibold">Confirm each separately before quoting</p><ul className="list-disc ps-5"><li>Appraisal of the customer's vehicle</li><li>Lender payoff</li><li>Dealer terms and any offer</li><li>Lender approval</li></ul></div>
    </section>
  );
}
