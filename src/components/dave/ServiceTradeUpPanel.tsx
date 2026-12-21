import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { tradeUpConfirm, tradeUpOptions, type TradeUpOptions } from '@/lib/dave/trade-up.functions';
import { COMFORT_CHOICES, TRADE_UP_CONDITIONS, TRADE_UP_DISCLOSURE, featureDifferences, keepVsUpgrade, money, type ComfortKind, type CurrentVehicle, type TradeUpCondition, type UpgradeInputs } from '@/lib/dave/trade-up';

type Api = { options: (a: { data: { secret: string; selected: string | null; currentVin: string } }) => Promise<TradeUpOptions>; confirm: (a: { data: { secret: string; selected: string | null; current: CurrentVehicle; inputs: UpgradeInputs; contact: { name: string; email: string; phone: string }; consent: true } }) => Promise<{ queued: true; duplicate: boolean }> };
const num = (s: string) => (s.trim() === '' || !Number.isFinite(Number(s)) ? null : Number(s));
const sel = 'h-10 w-full rounded-md border border-input bg-background px-2 text-sm';
const show = (n: number | null, unknown = 'Not known') => (n === null ? unknown : money(n));

/** Optional keep-vs-upgrade comparison for an approved service sign. Nothing leaves this screen until the shopper asks a manager to confirm. */
export function ServiceTradeUpPanel({ secret, activeToken, dealer, assistant, queued, onQueued, onBrowse, api }: { secret: string; activeToken: string | null; dealer: string; assistant: string; queued: boolean; onQueued: () => void; onBrowse: () => void; api?: Api }) {
  const real: Api = { options: useServerFn(tradeUpOptions), confirm: useServerFn(tradeUpConfirm) };
  const call = api ?? real;
  const [optIn, setOptIn] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sendError, setSendError] = useState(''), [sent, setSent] = useState(false);
  const [f, setF] = useState({ year: '', make: '', model: '', vin: '', miles: '', condition: '' as TradeUpCondition, payoff: '', noLoan: false, payment: '', months: '', improve: '', comfort: 'skip' as ComfortKind, comfortAmount: '', down: '', tax: '', fees: '', apr: '', term: '', tradeValue: '' });
  const [options, setOptions] = useState<TradeUpOptions | null>(null), [shownFor, setShownFor] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value }));
  const vin = f.vin.trim().toUpperCase();
  const current: CurrentVehicle = { year: num(f.year), make: f.make.trim(), model: f.model.trim(), vin: /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : '', miles: num(f.miles), condition: f.condition, payoff: f.noLoan ? 0 : num(f.payoff), payment: f.noLoan ? 0 : num(f.payment), remainingTerm: f.noLoan ? 0 : num(f.months), improve: f.improve.trim(), ...(f.comfort === 'skip' ? {} : { comfort: { kind: f.comfort, amount: f.comfort === 'other' ? num(f.comfortAmount) : null } }) };
  const inputs: UpgradeInputs = { down: num(f.down) ?? 0, tax: num(f.tax), fees: num(f.fees), apr: num(f.apr), term: num(f.term), tradeValue: num(f.tradeValue) };
  const fresh = options && shownFor === activeToken ? options : null;
  const car = fresh?.vehicle ?? null;
  const result = car ? keepVsUpgrade(current, car.price, inputs, fresh?.rebate ?? 0) : null;
  const rows = car ? featureDifferences(fresh?.currentDecoded?.facts ?? null, car.facts) : [];
  const done = queued || sent;
  async function compare() {
    setError('');
    if (vin && !current.vin) { setError('That VIN is not 17 valid characters. Fix it or leave it blank.'); return; }
    setBusy(true);
    try { const o = await call.options({ data: { secret, selected: activeToken, currentVin: current.vin } }); setOptions(o); setShownFor(activeToken); if (o.submitted) setSent(true); }
    catch (e) { setError(e instanceof Error ? e.message : 'The comparison is unavailable right now.'); }
    finally { setBusy(false); }
  }
  async function confirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setSendError('');
    const d = new FormData(e.currentTarget), s = (k: string) => String(d.get(k) ?? '').trim();
    if (d.get('tradeUpConsent') !== 'on') { setSendError('Tick the box to share this summary with a manager. Nothing was sent.'); return; }
    setBusy(true);
    try { await call.confirm({ data: { secret, selected: activeToken, current, inputs, contact: { name: s('name'), email: s('email'), phone: s('phone') }, consent: true } }); setSent(true); onQueued(); }
    catch (x) { setSendError(x instanceof Error ? x.message : 'We could not reach the dealership team. Nothing was sent. You can try again.'); }
    finally { setBusy(false); }
  }
  const field = (k: keyof typeof f, label: string, extra: React.ComponentProps<typeof Input> = {}) => <label className="block min-w-0 text-xs">{label}<Input aria-label={label} value={String(f[k])} onChange={set(k)} disabled={done} {...extra} /></label>;
  const money$ = { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' } as const;
  const line = (label: string, value: string, note?: string) => <div className="flex flex-wrap justify-between gap-x-2 border-b border-border/60 py-1"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{value}{note && <span className="block text-right text-[11px] font-normal text-muted-foreground">{note}</span>}</dd></div>;
  return <details className="mt-6 border-t pt-4">
    <summary className="flex cursor-pointer items-center gap-2 font-semibold"><Scale className="size-4" />Keep my car or upgrade? Compare side by side</summary>
    <p className="mt-3 text-sm">Curious what an upgrade could look like while you wait? This is optional and there is no pressure to trade. {assistant} uses only what you type here — no service records, no credit score, no appraisal.</p>
    <label className="mt-3 flex gap-2 text-sm"><input type="checkbox" checked={optIn} onChange={e => setOptIn(e.target.checked)} />Yes, show me a keep vs upgrade comparison</label>
    {optIn && <div className="mt-4 space-y-4">
      <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Your current car (as you describe it)</legend>
        {field('year', 'Year', { type: 'number', min: 1900, max: 2100, inputMode: 'numeric' })}{field('make', 'Make', { maxLength: 40 })}{field('model', 'Model', { maxLength: 40 })}
        {field('vin', 'VIN (optional)', { maxLength: 17 })}{field('miles', 'Miles', { type: 'number', min: 0, inputMode: 'numeric' })}
        <label className="block text-xs">Condition<select aria-label="Condition" className={sel} value={f.condition} disabled={done} onChange={set('condition')}><option value="">Prefer not to say</option>{TRADE_UP_CONDITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="col-span-2 flex items-center gap-2 text-xs sm:col-span-3"><input type="checkbox" checked={f.noLoan} disabled={done} onChange={e => setF(x => ({ ...x, noLoan: e.target.checked }))} />I have no loan on this car</label>
        {!f.noLoan && <>{field('payoff', 'Loan payoff, if you know it', money$)}{field('payment', 'Current monthly payment', money$)}{field('months', 'Months left', { type: 'number', min: 0, max: 120, inputMode: 'numeric' })}</>}
        <label className="col-span-2 block text-xs">What would make an upgrade worthwhile? (optional)<select aria-label="What would make an upgrade worthwhile?" className={sel} value={f.comfort} disabled={done} onChange={set('comfort')}>{COMFORT_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        {f.comfort === 'other' && field('comfortAmount', 'Comfortable monthly amount', money$)}
        <label className="col-span-2 block text-xs sm:col-span-3">What would you like to improve?<Input aria-label="What would you like to improve?" maxLength={160} placeholder="More room, newer safety features, lower mileage…" value={f.improve} disabled={done} onChange={set('improve')} /></label>
      </fieldset>
      <div className="rounded-md border p-3 text-sm"><p className="font-semibold">Upgrade to compare</p>{activeToken ? <p className="text-muted-foreground">The car you are talking about in this chat{car ? `: ${car.title}` : ''}.</p> : <p className="text-muted-foreground">No car chosen yet.</p>}<Button type="button" variant="outline" size="sm" className="mt-2" onClick={onBrowse}>{activeToken ? 'Choose a different car' : 'Choose a car from this dealership'}</Button></div>
      <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Assumptions for the illustration</legend>
        {field('down', 'Down payment', money$)}{field('tax', 'Taxes, if known ($)', money$)}{field('fees', 'Fees, if known ($)', money$)}
        {field('apr', 'APR to illustrate (%)', { type: 'number', min: 0, max: 36, step: '0.1', inputMode: 'decimal' })}{field('term', 'Term to illustrate (months)', { type: 'number', min: 1, max: 96, inputMode: 'numeric' })}
        {field('tradeValue', 'Your own trade value estimate (optional)', money$)}
        {!!fresh?.rates.length && <label className="col-span-2 block text-xs sm:col-span-3">Or start from a rate this dealership has posted<select aria-label="Dealer posted rate" className={sel} value="" disabled={done} onChange={e => { const r = fresh.rates.find(x => x.id === e.target.value); if (r) setF(x => ({ ...x, apr: String(r.apr) })); }}><option value="">Choose a posted rate…</option>{fresh.rates.map(r => <option key={r.id} value={r.id}>{r.title} — {r.apr}% APR</option>)}</select></label>}
      </fieldset>
      <p className="text-xs text-muted-foreground">APR and term are assumptions you pick, not a rate you qualify for. Leave anything blank that you do not know — it is listed as missing rather than guessed.</p>
      <Button type="button" disabled={busy || !activeToken} onClick={() => void compare()}>{busy ? 'Checking…' : fresh ? 'Update comparison' : 'Show comparison'}</Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {options && !car && shownFor === activeToken && <p role="status" className="text-sm">That car is not available to compare right now. Choose another car from this dealership.</p>}
      {car && result && <section aria-label="Keep versus upgrade" className="space-y-3">
        <div className="grid grid-cols-2 gap-2 text-xs sm:gap-4 sm:text-sm">
          <article aria-label="Keep" className="min-w-0 rounded-md border p-2 sm:p-3"><h4 className="font-display text-base font-bold">Keep</h4><p className="mb-2 break-words font-medium">{[current.year, current.make, current.model].filter(Boolean).join(' ') || 'Your current car'}</p><dl>
            {line('Monthly payment', show(result.keep.payment), 'you entered')}{line('Months left', result.keep.remainingTerm === null ? 'Not known' : String(result.keep.remainingTerm))}{line('Payments remaining', show(result.keep.remainingTotal))}{line('Loan payoff', show(result.keep.payoff), result.keep.payoff === null ? undefined : 'unverified')}{line('Miles', current.miles === null ? 'Not given' : current.miles.toLocaleString())}
          </dl></article>
          <article aria-label="Upgrade" className="min-w-0 rounded-md border-2 border-primary p-2 sm:p-3"><h4 className="font-display text-base font-bold">Upgrade</h4><p className="mb-2 break-words font-medium">{car.title}{car.stock ? ` · Stock ${car.stock}` : ''}</p><dl>
            {line('Listed price', show(car.price, 'Not published'))}
            {result.upgrade.rebate > 0 && line('Approved dealer offer', `−${money(result.upgrade.rebate)}`)}
            {line('Taxes', show(result.upgrade.tax, 'Not included'), result.upgrade.tax === null ? 'unknown' : 'you entered')}{line('Fees', show(result.upgrade.fees, 'Not included'), result.upgrade.fees === null ? 'unknown' : 'you entered')}
            {line('Down payment', money(result.upgrade.down))}
            {line('Trade value', show(result.upgrade.tradeValue, 'Needs appraisal'), result.upgrade.tradeValue === null ? undefined : 'your estimate')}{line('Loan payoff', show(result.upgrade.payoff), result.upgrade.payoff === null ? undefined : 'unverified')}
            {line(result.upgrade.negativeEquity > 0 ? 'Owed beyond trade value' : 'Estimated equity', result.upgrade.equity === null ? 'Not known' : money(Math.abs(result.upgrade.equity)), result.upgrade.equity === null ? 'not assumed to be zero' : result.upgrade.negativeEquity > 0 ? 'added to the amount financed' : 'estimate, not confirmed')}
            {line('APR assumption', result.upgrade.apr === null ? 'Not chosen' : `${result.upgrade.apr}%`)}{line('Term assumption', result.upgrade.term === null ? 'Not chosen' : `${result.upgrade.term} months`)}
            {line('Amount financed', show(result.upgrade.financed, '—'))}{line('Estimated monthly', result.upgrade.monthly === null ? '—' : `${money(result.upgrade.monthly)}/mo`)}{line('Total of payments', show(result.upgrade.totalOfPayments, '—'))}
          </dl></article>
        </div>
        {result.error ? <p role="alert" className="text-sm text-destructive">{result.error}</p> : <p role="status" className="border-l-2 border-primary pl-3 text-sm font-medium">{result.label}.{result.note ? ` ${result.note}` : ''}</p>}
        {result.missing.length > 0 && <div className="text-sm"><p className="font-semibold">Still missing</p><ul className="list-disc ps-5 text-muted-foreground">{result.missing.map(m => <li key={m}>{m}</li>)}</ul></div>}
        <div className="text-sm"><p className="font-semibold">What is different about the upgrade</p>
          {rows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr><th className="p-1.5">Detail</th><th className="p-1.5">Your car</th><th className="p-1.5">Upgrade</th></tr></thead><tbody>{rows.map(r => <tr key={r.label} className="border-t"><td className="p-1.5">{r.label}</td><td className="p-1.5 text-muted-foreground">{r.current ?? 'Not verified'}</td><td className={`p-1.5 ${r.differs ? 'font-semibold' : ''}`}>{r.upgrade}</td></tr>)}</tbody></table></div> : <p className="text-muted-foreground">No VIN-verified details are on file for this car yet, so {assistant} is not listing features.</p>}
          <p className="mt-1 text-xs text-muted-foreground">Upgrade details come from the manufacturer's VIN record for VIN {car.vin ?? 'not on file'}. {fresh?.currentDecoded ? `Your VIN decodes as ${fresh.currentDecoded.title}.` : 'Add your VIN above to compare your car detail by detail.'}{car.listed.length ? ` Dealer-listed equipment: ${car.listed.slice(0, 8).join(', ')}.` : ''}</p>
        </div>
        {!!fresh?.offers.length && <div className="text-sm"><p className="font-semibold">Offers from {dealer}</p><ul className="space-y-2">{fresh.offers.map(o => <li key={o.id} className="rounded-md border p-2"><p className="font-medium">{o.title}{o.amount !== null && o.status === 'applied' ? ` · ${money(o.amount)}` : ''} <span className="ms-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold uppercase">{o.status === 'applied' ? 'Applied' : o.status === 'review' ? 'For manager review' : 'Service offer'}</span></p><p>{o.terms}</p><p className="text-xs text-muted-foreground">{o.disclaimer} {o.reason}</p></li>)}</ul></div>}
        <p className="text-xs text-muted-foreground">{TRADE_UP_DISCLOSURE}</p>
        {done ? <p role="status" className="rounded-md border border-primary p-3 text-sm">Your summary is with a {dealer} manager for review. Nothing is confirmed yet: the appraisal, the payoff, the dealer's terms and any lender approval are each confirmed separately. No appointment has been made.</p> : <form className="space-y-3 rounded-md border p-3" onSubmit={e => void confirm(e)}>
          <p className="font-semibold">Have a manager confirm these numbers</p>
          <p className="text-xs text-muted-foreground">Shares only this summary, the car you chose and how to reach you. Without this step nothing is sent to anyone.</p>
          <div className="grid gap-3 sm:grid-cols-3"><label className="block text-xs">Name<Input name="name" aria-label="Name" required maxLength={80} /></label><label className="block text-xs">Email<Input name="email" aria-label="Email" type="email" maxLength={200} /></label><label className="block text-xs">Phone<Input name="phone" aria-label="Phone" maxLength={40} /></label></div>
          <label className="flex gap-2 text-sm"><input name="tradeUpConsent" type="checkbox" />I agree to share this summary and my contact details with a {dealer} manager to review these numbers. This is not a credit application, an appointment or a marketing sign-up.</label>
          {sendError && <p role="alert" className="text-sm text-destructive">{sendError}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Sending…' : sendError ? 'Try again' : 'Have a manager confirm these numbers'}</Button>
        </form>}
      </section>}
    </div>}
  </details>;
}
