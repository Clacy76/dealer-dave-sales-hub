import { useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UkHeader } from './RegionalPreview';
import { UK_PROFILE } from '@/lib/region-profile';
import { UK_DEAL_ASSUMPTIONS, UK_DEAL_DISCLAIMER, UK_DEMO_CARS, formatGbp, ukCash, ukHp, ukPch, ukPcp, type UkBase, type UkDealInput } from '@/lib/uk-deal';

type FeeRow = { id: number; label: string; amount: string; financed: boolean };
const FIRST_CAR = UK_DEMO_CARS[0];
/** Blank stays blank (nothing is assumed); anything else must read as a number or the calculator explains why not. */
const num = (text: string) => { const t = text.replace(/[£,\s]/g, ''); return t === '' ? null : Number(t); };

function Field({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: string; onChange: (value: string) => void }) {
  return <div className="uk-deal-field"><label htmlFor={id}>{label}</label><input id={id} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={event => onChange(event.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />{hint ? <small id={`${id}-hint`}>{hint}</small> : null}</div>;
}
const Row = ({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) => <div className={strong ? 'uk-deal-row uk-deal-row-strong' : 'uk-deal-row'}><dt>{label}</dt><dd>{value}</dd></div>;
const Problems = ({ errors }: { errors: readonly string[] }) => errors.length ? <ul className="uk-deal-errors" aria-live="polite">{errors.map(error => <li key={error}>{error}</li>)}</ul> : null;
function Applied({ base }: { base: UkBase | null }) {
  if (!base) return null;
  return <><Row label="Vehicle price (VAT-inclusive assumption)" value={formatGbp(base.price)} />
    <Row label="Fees you entered" value={base.feesTotal ? formatGbp(base.feesTotal) : 'None entered'} />
    <Row label="Cash deposit" value={`− ${formatGbp(base.deposit)}`} />
    <Row label={base.netEquity < 0 ? 'Negative part-exchange equity (added)' : 'Net part-exchange equity'} value={`${base.netEquity < 0 ? '+' : '−'} ${formatGbp(Math.abs(base.netEquity))}`} /></>;
}

export function UkDealPreview() {
  const [car, setCar] = useState<string>(FIRST_CAR.id);
  const [f, setF] = useState({ price: String(FIRST_CAR.price), deposit: '', valuation: '', settlement: '', term: '48', rate: '', balloon: '' });
  const [fees, setFees] = useState<FeeRow[]>([]);
  const set = (key: keyof typeof f) => (value: string) => setF(current => ({ ...current, [key]: value }));
  const editFee = (id: number, patch: Partial<FeeRow>) => setFees(rows => rows.map(row => row.id === id ? { ...row, ...patch } : row));
  const input: UkDealInput = { price: num(f.price), deposit: num(f.deposit), partExValuation: num(f.valuation), settlement: num(f.settlement), termMonths: num(f.term), annualRatePct: num(f.rate), balloon: num(f.balloon), fees: fees.map(fee => ({ label: fee.label, amount: num(fee.amount), financed: fee.financed })) };
  const cash = ukCash(input), hp = ukHp(input), pcp = ukPcp(input), pch = ukPch(null);
  const base = cash.base;
  const dash = <span className="uk-deal-none">Needs more information</span>;
  return <div className="regional-preview uk-editorial uk-deal" lang={UK_PROFILE.locale}>
    <a className="regional-skip" href="#uk-deal-main">Skip to content</a>
    <UkHeader page="deal" />
    <main id="uk-deal-main">
      <section className="uk-deal-hero" aria-labelledby="uk-deal-title"><p className="uk-editorial-badge">UK PREVIEW</p><h1 id="uk-deal-title">Your Deal. Laid Out Clearly.</h1><p className="uk-editorial-subhead">A demo deal screen with D.A.V.E. Explore cash, HP, PCP and PCH in pounds, with your part-exchange.</p><p className="uk-deal-disclaimer"><strong>{UK_DEAL_DISCLAIMER}</strong> Nothing you type here is sent or stored, and no personal details are asked for.</p><Link to="/uk" className="uk-editorial-link"><ArrowLeft aria-hidden="true" size={20} />Back to the UK preview</Link></section>
      <div className="uk-deal-grid">
        <section className="uk-deal-inputs" aria-labelledby="uk-deal-inputs-title">
          <h2 id="uk-deal-inputs-title">Your figures</h2>
          <div className="uk-deal-cars" role="group" aria-label="Synthetic demonstration vehicles">{UK_DEMO_CARS.map(item => <button key={item.id} type="button" aria-pressed={car === item.id} onClick={() => { setCar(item.id); set('price')(String(item.price)); }}><span>{item.name}</span><span>{item.detail}</span><span>{formatGbp(item.price * 100)} demonstration price</span></button>)}</div>
          <p className="uk-deal-hint">Synthetic demonstration vehicles. Not real listings, not from any dealer or source, and no availability is implied.</p>
          <Field id="uk-price" label="Agreed demonstration vehicle price (£)" hint="Assumed to include VAT. Not dealer-confirmed." value={f.price} onChange={set('price')} />
          <Field id="uk-deposit" label="Cash deposit (£)" value={f.deposit} onChange={set('deposit')} />
          <Field id="uk-valuation" label="Part-exchange valuation (£)" hint="Your own figure; this preview does not value cars." value={f.valuation} onChange={set('valuation')} />
          <Field id="uk-settlement" label="Settlement balance on your current car (£)" hint="What is still owed, if anything. It is taken off the valuation." value={f.settlement} onChange={set('settlement')} />
          {base ? <p className={base.netEquity < 0 ? 'uk-deal-equity uk-deal-equity-negative' : 'uk-deal-equity'} aria-live="polite">{base.netEquity < 0 ? `Negative equity: ${formatGbp(-base.netEquity)} is added to what you pay or finance.` : `Net part-exchange equity: ${formatGbp(base.netEquity)} comes off what you pay or finance.`}</p> : null}
          <Field id="uk-term" label="Term (months)" hint="Used for HP and PCP. Change it to any whole number from 6 to 84." value={f.term} onChange={set('term')} />
          <Field id="uk-rate" label="Illustrative annual interest rate (% a year)" hint="Optional. A nominal rate you choose, not an APR. None is suggested; leave it blank and no payment is estimated." value={f.rate} onChange={set('rate')} />
          <Field id="uk-balloon" label="Optional final payment for PCP (£)" hint="Sometimes called a GFV or balloon. Your own figure, not a lender quote." value={f.balloon} onChange={set('balloon')} />
          <fieldset className="uk-deal-fees"><legend>Fees (optional, itemised by you)</legend>
            {fees.length === 0 ? <p className="uk-deal-hint">No fees are included unless you add them.</p> : null}
            {fees.map((fee, index) => <div key={fee.id} className="uk-deal-fee"><div><label htmlFor={`uk-fee-label-${fee.id}`}>Fee {index + 1} description</label><input id={`uk-fee-label-${fee.id}`} type="text" autoComplete="off" value={fee.label} onChange={event => editFee(fee.id, { label: event.target.value })} /></div><div><label htmlFor={`uk-fee-amount-${fee.id}`}>Fee {index + 1} amount (£)</label><input id={`uk-fee-amount-${fee.id}`} type="text" inputMode="decimal" autoComplete="off" value={fee.amount} onChange={event => editFee(fee.id, { amount: event.target.value })} /></div><label className="uk-deal-check"><input type="checkbox" checked={fee.financed} onChange={event => editFee(fee.id, { financed: event.target.checked })} />Add to finance</label><button type="button" aria-label={`Remove fee ${index + 1}`} onClick={() => setFees(rows => rows.filter(row => row.id !== fee.id))}><Trash2 aria-hidden="true" size={18} /></button></div>)}
            <button type="button" className="uk-deal-add" onClick={() => setFees(rows => [...rows, { id: (rows.at(-1)?.id ?? 0) + 1, label: '', amount: '', financed: false }])}><Plus aria-hidden="true" size={18} />Add a fee</button>
          </fieldset>
        </section>
        <section className="uk-deal-results" aria-labelledby="uk-deal-results-title">
          <h2 id="uk-deal-results-title">Ways to pay</h2>
          <Tabs defaultValue="cash" className="uk-deal-tabs">
            <TabsList aria-label="Ways to pay"><TabsTrigger value="cash">Cash</TabsTrigger><TabsTrigger value="hp">HP</TabsTrigger><TabsTrigger value="pcp">PCP</TabsTrigger><TabsTrigger value="pch">PCH</TabsTrigger></TabsList>
            <TabsContent value="cash"><h3>Cash purchase</h3><Problems errors={cash.errors} />{cash.balanceDue !== null && cash.totalPayable !== null ? <dl><Applied base={base} /><Row strong label="Balance due on completion" value={formatGbp(cash.balanceDue)} /><Row label="Total payable, including deposit and part-exchange equity" value={formatGbp(cash.totalPayable)} /><Row label="Finance charges" value="None" /></dl> : null}<p className="uk-deal-note">The deposit, your part-exchange and any fees you entered are applied up front. No finance is involved.</p></TabsContent>
            <TabsContent value="hp"><h3>Hire purchase (HP)</h3><Problems errors={hp.errors} /><dl><Applied base={base} />{hp.amountFinanced !== null ? <Row label="Amount financed" value={formatGbp(hp.amountFinanced)} /> : null}{hp.estimate ? <><Row strong label={`Estimated monthly payment × ${hp.estimate.payments}`} value={formatGbp(hp.estimate.monthly)} />{hp.estimate.finalRegularPayment !== hp.estimate.monthly ? <Row label="Final monthly payment (adjusted by pennies)" value={formatGbp(hp.estimate.finalRegularPayment)} /> : null}<Row label="Finance charge" value={formatGbp(hp.estimate.financeCharge)} /><Row label="Total repayment" value={formatGbp(hp.estimate.totalRepayment)} /><Row label="Total payable, including deposit, upfront fees and part-exchange equity" value={formatGbp(hp.estimate.totalPayable)} /></> : null}</dl><p className="uk-deal-note">With hire purchase the car becomes yours only after all contractual payments and fees have been made. Any lender fees are not included unless you entered them.</p></TabsContent>
            <TabsContent value="pcp"><h3>Personal contract purchase (PCP)</h3><Problems errors={pcp.errors} /><dl><Applied base={base} />{pcp.amountFinanced !== null ? <Row label="Amount financed" value={formatGbp(pcp.amountFinanced)} /> : null}{pcp.estimate ? <><Row strong label={`Estimated monthly payment × ${pcp.estimate.payments}`} value={formatGbp(pcp.estimate.monthly)} />{pcp.estimate.finalRegularPayment !== pcp.estimate.monthly ? <Row label="Final monthly payment (adjusted by pennies)" value={formatGbp(pcp.estimate.finalRegularPayment)} /> : null}<Row label="Optional final payment you entered" value={formatGbp(pcp.estimate.balloon)} /><Row label="Finance charge if you keep the car" value={formatGbp(pcp.estimate.financeCharge)} /></> : null}</dl>{pcp.estimate ? <div className="uk-deal-outcomes"><div><h4>Return the car</h4><p className="uk-deal-figure">{formatGbp(pcp.estimate.totalIfReturned)}</p><p>Total paid without the optional final payment. Returning is subject to the agreed mileage, the car’s condition and the contract.</p></div><div><h4>Keep the car</h4><p className="uk-deal-figure">{formatGbp(pcp.estimate.totalIfKept)}</p><p>Total payable including the optional final payment of {formatGbp(pcp.estimate.balloon)}.</p></div></div> : null}<p className="uk-deal-note">The optional final payment is your own figure. It is not a lender quote, an eligibility decision or a guarantee of what the car will be worth.</p></TabsContent>
            <TabsContent value="pch"><h3>Personal contract hire (PCH)</h3><p className="uk-deal-nopch" role="status">{pch.available ? '' : pch.message}</p><p className="uk-deal-note">PCH is a lease, not a purchase. You pay an initial rental, then fixed monthly rentals, keep within an agreed mileage and condition, and return the car at the end. You do not own it. This preview does not calculate or request PCH quotes; a figure would appear here only if a verified quote had been supplied.</p></TabsContent>
          </Tabs>
          <section id="uk-deal-compare" className="uk-deal-compare" aria-labelledby="uk-deal-compare-title"><h3 id="uk-deal-compare-title">Compare totals</h3>
            <table><thead><tr><th scope="col">Way to pay</th><th scope="col">Monthly</th><th scope="col">Total</th></tr></thead><tbody>
              <tr><th scope="row">Cash</th><td>None</td><td>{cash.totalPayable !== null ? formatGbp(cash.totalPayable) : dash}</td></tr>
              <tr><th scope="row">HP</th><td>{hp.estimate ? formatGbp(hp.estimate.monthly) : dash}</td><td>{hp.estimate ? formatGbp(hp.estimate.totalPayable) : dash}</td></tr>
              <tr><th scope="row">PCP, return the car</th><td>{pcp.estimate ? formatGbp(pcp.estimate.monthly) : dash}</td><td>{pcp.estimate ? formatGbp(pcp.estimate.totalIfReturned) : dash}</td></tr>
              <tr><th scope="row">PCP, keep the car</th><td>{pcp.estimate ? formatGbp(pcp.estimate.monthly) : dash}</td><td>{pcp.estimate ? formatGbp(pcp.estimate.totalIfKept) : dash}</td></tr>
              <tr><th scope="row">PCH</th><td colSpan={2}>{pch.available ? '' : pch.message}</td></tr>
            </tbody></table>
            <p className="uk-deal-note">Totals include your deposit, upfront fees and any positive part-exchange equity. Returning a car on PCP means you have paid less but do not own it, so the rows are not like for like.</p>
          </section>
        </section>
      </div>
      <section id="uk-deal-assumptions" className="uk-editorial-disclosure" aria-labelledby="uk-deal-assumptions-title"><h2 id="uk-deal-assumptions-title">How these figures are worked out</h2><ul className="uk-deal-assumptions">{UK_DEAL_ASSUMPTIONS.map(item => <li key={item}>{item}</li>)}</ul><p><strong>{UK_DEAL_DISCLAIMER}</strong></p><p>Preview / coming soon. No live UK stock, lenders, credit applications or approved quotes. No credit check is run and nothing is submitted.</p></section>
    </main>
    <footer className="uk-editorial-footer">DealerIQ UK · Demo deal screen · Preview only · No UK market activation</footer>
  </div>;
}
