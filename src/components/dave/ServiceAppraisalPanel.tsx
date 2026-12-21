import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { BadgeDollarSign } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { appraisalAsk, appraisalCheck } from '@/lib/dave/appraisal.functions';
import { APPRAISAL_DISCLOSURE, APPRAISAL_INTENTS, COMFORT_CHOICES, OFFER_TYPES, PROPOSAL_DISCLOSURE, type AppraisalInput, type AppraisalIntent, type ComfortKind, type CustomerView } from '@/lib/dave/appraisal';
import { TRADE_UP_CONDITIONS, money, type TradeUpCondition } from '@/lib/dave/trade-up';

type Status = { inChat: boolean; view: CustomerView | null };
export type AppraisalApi = { ask: (a: { data: { secret: string; request: AppraisalInput; contact: { name: string; email: string; phone: string }; consent: true } }) => Promise<{ queued: true; duplicate: boolean; inChat: boolean }>; check: (a: { data: { secret: string } }) => Promise<Status> };
const num = (s: string) => (s.trim() === '' || !Number.isFinite(Number(s)) ? null : Number(s));
const sel = 'h-10 w-full rounded-md border border-input bg-background px-2 text-sm';
export const NO_PRESSURE = 'No pressure. Take your time.';

/** Optional "Get an offer while I wait" for an approved service sign: sell, trade or both, with no replacement car or budget required. */
export function ServiceAppraisalPanel({ secret, dealer, assistant, queued, onQueued, api }: { secret: string; dealer: string; assistant: string; queued: boolean; onQueued: () => void; api?: AppraisalApi }) {
  const real: AppraisalApi = { ask: useServerFn(appraisalAsk), check: useServerFn(appraisalCheck) };
  const call = api ?? real;
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState<{ duplicate: boolean } | null>(null), [status, setStatus] = useState<Status | null>(null), [checkError, setCheckError] = useState('');
  const [f, setF] = useState({ intent: 'sell' as AppraisalIntent, year: '', make: '', model: '', vin: '', miles: '', condition: '' as TradeUpCondition, roRef: '', location: '', payment: '', payoff: '', months: '', comfort: 'skip' as ComfortKind, comfortAmount: '', intro: false });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value }));
  const field = (k: keyof typeof f, label: string, extra: React.ComponentProps<typeof Input> = {}) => <label className="block min-w-0 text-xs">{label}<Input aria-label={label} value={String(f[k])} onChange={set(k)} {...extra} /></label>;
  const money$ = { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' } as const;
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError('');
    const d = new FormData(e.currentTarget), s = (k: string) => String(d.get(k) ?? '').trim(), vin = f.vin.trim().toUpperCase();
    if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) { setError('That VIN is not 17 valid characters. Fix it or leave it blank.'); return; }
    if (d.get('appraisalConsent') !== 'on') { setError('Tick the box to ask for an appraisal offer. Nothing was sent.'); return; }
    const upgrade = f.intent !== 'sell' && (f.payment || f.payoff || f.months || f.comfort !== 'skip');
    const request: AppraisalInput = { intent: f.intent, year: num(f.year), make: f.make.trim(), model: f.model.trim(), vin, miles: num(f.miles), condition: f.condition, roRef: f.roRef.trim(), location: f.location.trim(), introOptIn: f.intro, budget: upgrade ? { payment: num(f.payment), payoff: num(f.payoff), remainingTerm: num(f.months), comfort: { kind: f.comfort, amount: f.comfort === 'other' ? num(f.comfortAmount) : null } } : null };
    setBusy(true);
    try { const r = await call.ask({ data: { secret, request, contact: { name: s('name'), email: s('email'), phone: s('phone') }, consent: true } }); setSent({ duplicate: r.duplicate }); setStatus({ inChat: r.inChat, view: r.inChat ? { status: 'waiting', offer: null, proposal: null } : null }); onQueued(); }
    catch (x) { setError(x instanceof Error ? x.message : 'We could not reach the dealership team. Nothing was sent. You can try again.'); }
    finally { setBusy(false); }
  }
  async function check() {
    setCheckError(''); setBusy(true);
    try { setStatus(await call.check({ data: { secret } })); } catch { setCheckError('We could not check right now. Your request is still with the team; try again in a moment.'); } finally { setBusy(false); }
  }
  const v = status?.view, line = (k: string, val: string) => <div className="flex flex-wrap justify-between gap-x-2 border-b border-border/60 py-1"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{val}</dd></div>;
  return <details className="mt-6 border-t pt-4">
    <summary className="flex cursor-pointer items-center gap-2 font-semibold"><BadgeDollarSign className="size-4" />Get an offer while I wait</summary>
    <p className="mt-3 text-sm">Want to know what {dealer} would offer for your vehicle while it is here? You can sell it, trade it or just find out — you do not need to pick another car. {NO_PRESSURE}</p>
    {!sent && <form className="mt-4 space-y-4" onSubmit={e => void send(e)}>
      <label className="block text-xs">I would like to<select aria-label="I would like to" className={sel} value={f.intent} onChange={set('intent')}>{APPRAISAL_INTENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Your vehicle (as you describe it)</legend>
        {field('year', 'Vehicle year', { type: 'number', min: 1900, max: 2100, inputMode: 'numeric' })}{field('make', 'Vehicle make', { maxLength: 40 })}{field('model', 'Vehicle model', { maxLength: 40 })}
        {field('vin', 'Vehicle VIN (optional)', { maxLength: 17 })}{field('roRef', 'Repair order number (optional)', { maxLength: 30 })}{field('miles', 'Vehicle miles', { type: 'number', min: 0, inputMode: 'numeric' })}
        <label className="block text-xs">Vehicle condition<select aria-label="Vehicle condition" className={sel} value={f.condition} onChange={set('condition')}><option value="">Prefer not to say</option>{TRADE_UP_CONDITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <div className="col-span-2">{field('location', 'Where are you waiting? (optional)', { maxLength: 60, placeholder: 'Service lounge, cashier, I left already…' })}</div>
      </fieldset>
      {f.intent !== 'sell' && <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3"><legend className="mb-1 text-sm font-semibold">If you might upgrade (optional)</legend>
        <p className="col-span-2 text-xs text-muted-foreground sm:col-span-3">Skip any of this. It only helps the manager see whether a car could fit; it is not a credit application and {assistant} never asks for a credit score here.</p>
        {field('payment', 'Monthly payment now', money$)}{field('payoff', 'Approximate payoff', money$)}{field('months', 'Months remaining', { type: 'number', min: 0, max: 120, inputMode: 'numeric' })}
        <label className="col-span-2 block text-xs sm:col-span-2">What would make an upgrade worthwhile?<select aria-label="What would make an upgrade worthwhile?" className={sel} value={f.comfort} onChange={set('comfort')}>{COMFORT_CHOICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {f.comfort === 'other' && field('comfortAmount', 'Comfortable monthly amount', money$)}
      </fieldset>}
      <div className="grid gap-3 sm:grid-cols-3"><label className="block text-xs">Your name<Input name="name" aria-label="Your name" required maxLength={80} /></label><label className="block text-xs">Your email<Input name="email" aria-label="Your email" type="email" maxLength={200} /></label><label className="block text-xs">Your phone<Input name="phone" aria-label="Your phone" maxLength={40} /></label></div>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={f.intro} onChange={e => setF(x => ({ ...x, intro: e.target.checked }))} />Optional: a salesperson may introduce themselves about this.</label>
      <label className="flex gap-2 text-sm"><input name="appraisalConsent" type="checkbox" />I agree to have {dealer} appraise my vehicle and to share these details and how to reach me with its manager for that purpose. This is not a credit application, an appointment or a marketing sign-up.</label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {queued && <p className="text-xs text-muted-foreground">You already sent a request from this chat, so this adds your appraisal request to it rather than creating a second one.</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy ? 'Sending…' : error ? 'Try again' : 'Ask for my offer'}</Button>{queued && !status && <Button type="button" variant="outline" disabled={busy} onClick={() => void check()}>Already asked? Check for my offer</Button>}</div>
      {checkError && !status && <p role="alert" className="text-sm text-destructive">{checkError}</p>}
    </form>}
    {(sent || status) && <div role="status" className="mt-4 space-y-3 rounded-md border border-primary p-3 text-sm">
      {sent && <p>{sent.duplicate && !status?.inChat ? `Your earlier request is already with the ${dealer} team, so nothing new was sent. Let them know you would like an appraisal offer.` : `Your request is with a ${dealer} manager. No amount has been promised and no appointment has been made.`} {NO_PRESSURE}</p>}
      {status && !status.inChat && <p>The manager will bring your offer to you in person. It will not appear in this chat.</p>}
      {status?.inChat && <>
        {(!v || v.status === 'waiting') && <p>No offer has been released yet. A manager releases it here once your vehicle has been looked at.</p>}
        {v?.status === 'expired' && <p>That offer has expired. Ask the team for a fresh one.</p>}
        {v?.offer && <section aria-label="Your offer" className="rounded-md border-2 border-primary p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Offer from {dealer}</p>
          <p className="font-display text-3xl font-bold tabular-nums">{money(v.offer.amount)}</p>
          <p className="font-medium">{OFFER_TYPES.find(t => t[0] === v.offer?.type)?.[1]}</p>
          {v.offer.conditions && <p className="mt-1">Conditions: {v.offer.conditions}</p>}
          <p className="mt-1">{v.offer.expiresOn ? `Good through ${v.offer.expiresOn}.` : 'Ask the manager how long this offer stands.'}</p>
          <p className="mt-2 text-xs text-muted-foreground">{APPRAISAL_DISCLOSURE}</p>
        </section>}
        {v?.proposal && <section aria-label="Upgrade proposal" className="rounded-md border p-3">
          <p className="font-semibold">Upgrade the desk reviewed for you: {v.proposal.title}{v.proposal.stock ? ` · Stock ${v.proposal.stock}` : ''}</p>
          <dl className="mt-1">{line('Listed price', money(v.proposal.price))}{v.proposal.discount > 0 && line('Dealer discount', `−${money(v.proposal.discount)}`)}{line('Taxes', money(v.proposal.tax))}{line('Fees', money(v.proposal.fees))}{line('Down payment', money(v.proposal.down))}{line('Your vehicle (offer above)', money(v.offer?.amount ?? 0))}{line('Loan payoff', v.proposal.payoff === null ? 'Not confirmed' : money(v.proposal.payoff))}{v.proposal.equity !== null && line(v.proposal.equity < 0 ? 'Owed beyond the offer' : 'Equity', money(Math.abs(v.proposal.equity)))}{line('APR', `${v.proposal.apr}%`)}{line('Term', `${v.proposal.term} months`)}{line('Amount financed', money(v.proposal.financed))}{line('Monthly', `${money(v.proposal.monthly)}/mo`)}{line('Total of payments', money(v.proposal.totalOfPayments))}</dl>
          {v.proposal.note && <p className="mt-1">{v.proposal.note}</p>}
          <p className="mt-2 text-xs text-muted-foreground">{PROPOSAL_DISCLOSURE} {NO_PRESSURE}</p>
        </section>}
        <Button type="button" variant="outline" disabled={busy} onClick={() => void check()}>{busy ? 'Checking…' : 'Check for my offer'}</Button>
        {checkError && <p role="alert" className="text-destructive">{checkError}</p>}
      </>}
    </div>}
  </details>;
}
