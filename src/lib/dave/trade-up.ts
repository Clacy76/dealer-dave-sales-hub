/**
 * Service Trade-Up v1: pure keep-vs-upgrade illustration, VIN-grounded feature rows and dealer service-offer
 * eligibility. Ordinary arithmetic only; no model calls. Shopper-entered values stay labeled as the shopper's own,
 * unknown trade value/payoff is never treated as zero equity, and nothing here is an approval, quote or saving.
 */
import { z } from 'zod';
import { paymentScenario } from './shopping';

export const TRADE_UP_CONDITIONS = [['excellent', 'Excellent'], ['good', 'Good'], ['fair', 'Fair'], ['needs_work', 'Needs work']] as const;
export type TradeUpCondition = '' | (typeof TRADE_UP_CONDITIONS)[number][0];
export const COMFORT_CHOICES = [['same', 'About the same payment'], ['plus75', 'Up to $75 more a month'], ['plus100', 'Up to $100 more a month'], ['other', 'Another monthly amount'], ['skip', 'Skip this']] as const;
export type ComfortKind = (typeof COMFORT_CHOICES)[number][0];
/** What the shopper said would make an upgrade worthwhile. Optional, shopper-stated, and never a credit or approval input. */
export type Comfort = { kind: ComfortKind; amount: number | null };
/** Everything is typed in by the shopper; payoff 0 means they said there is no loan, null means not given. */
export type CurrentVehicle = { year: number | null; make: string; model: string; vin: string; miles: number | null; condition: TradeUpCondition; payoff: number | null; payment: number | null; remainingTerm: number | null; improve: string; comfort?: Comfort | undefined };
export type UpgradeInputs = { down: number; tax: number | null; fees: number | null; apr: number | null; term: number | null; tradeValue: number | null };
export type ScenarioKind = 'none' | 'excluding_trade' | 'excluding_unknowns' | 'all_in';
export type KeepVsUpgrade = {
  error: string | null; kind: ScenarioKind; label: string; missing: string[];
  keep: { payment: number | null; remainingTerm: number | null; remainingTotal: number | null; payoff: number | null };
  upgrade: { price: number | null; rebate: number; netPrice: number | null; tax: number | null; fees: number | null; down: number; tradeValue: number | null; payoff: number | null; equity: number | null; negativeEquity: number; apr: number | null; term: number | null; financed: number | null; monthly: number | null; totalOfPayments: number | null };
  note: string | null;
};
const cents = (n: number) => Math.round(n * 100) / 100;
export const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const SCENARIO_LABEL: Record<ScenarioKind, string> = {
  none: 'No payment shown yet',
  excluding_trade: 'Illustration that leaves out your trade — trade value and payoff are not both known, so equity is not assumed',
  excluding_unknowns: 'Illustration that leaves out taxes or fees that are not known yet',
  all_in: 'Illustration using the figures you entered — your trade value is your own estimate until a manager confirms it',
};

/** Keep vs upgrade from shopper inputs, the listed price and any applied approved rebate. Never claims a saving. */
export function keepVsUpgrade(current: CurrentVehicle, price: number | null, i: UpgradeInputs, rebate = 0): KeepVsUpgrade {
  const keep = { payment: current.payment, remainingTerm: current.remainingTerm, remainingTotal: current.payment !== null && current.remainingTerm !== null ? cents(current.payment * current.remainingTerm) : null, payoff: current.payoff };
  const equity = i.tradeValue !== null && current.payoff !== null ? cents(i.tradeValue - current.payoff) : null;
  const applied = price === null ? 0 : Math.min(Math.max(0, rebate), price);
  const upgrade: KeepVsUpgrade['upgrade'] = { price, rebate: applied, netPrice: price === null ? null : cents(price - applied), tax: i.tax, fees: i.fees, down: i.down, tradeValue: i.tradeValue, payoff: current.payoff, equity, negativeEquity: equity !== null && equity < 0 ? -equity : 0, apr: i.apr, term: i.term, financed: null, monthly: null, totalOfPayments: null };
  const missing: string[] = [];
  if (price === null) missing.push('Listed price for this car');
  if (i.tax === null) missing.push('Taxes');
  if (i.fees === null) missing.push('Dealer and registration fees');
  if (i.tradeValue === null) missing.push('Trade value (needs an appraisal)');
  if (current.payoff === null) missing.push('Loan payoff on your current car');
  if (i.apr === null) missing.push('APR to illustrate with');
  if (i.term === null) missing.push('Term to illustrate with');
  if (current.payment === null) missing.push('Your current monthly payment');
  if (current.remainingTerm === null) missing.push('Months left on your current loan');
  const none = (error: string | null): KeepVsUpgrade => ({ error, kind: 'none', label: SCENARIO_LABEL.none, missing, keep, upgrade, note: null });
  const entered = [i.down, i.tax, i.fees, i.tradeValue, current.payoff, current.payment, current.remainingTerm, current.miles];
  if (entered.some(n => n !== null && (!Number.isFinite(n) || n < 0))) return none('Enter amounts of zero or more');
  if (upgrade.netPrice === null || i.apr === null || i.term === null) return none(null);
  let s: ReturnType<typeof paymentScenario>;
  try { s = paymentScenario({ price: upgrade.netPrice, down: i.down, tradeEquity: equity, tax: i.tax, fees: i.fees, apr: i.apr, term: i.term, target: null }); }
  catch { return none('Enter an APR from 0 to 36 and a term from 1 to 96 months'); }
  const kind: ScenarioKind = equity === null ? 'excluding_trade' : i.tax === null || i.fees === null ? 'excluding_unknowns' : 'all_in';
  upgrade.financed = s.financed; upgrade.monthly = s.payment; upgrade.totalOfPayments = cents(s.payment * i.term);
  return { error: null, kind, label: SCENARIO_LABEL[kind], missing, keep, upgrade, note: comparisonNote(kind, keep, s.payment, i.term, upgrade.totalOfPayments) };
}
/** Neutral monthly comparison, only for an all-in illustration. A lower monthly figure is never described as a saving. */
function comparisonNote(kind: ScenarioKind, keep: KeepVsUpgrade['keep'], monthly: number, term: number, total: number): string | null {
  if (kind !== 'all_in' || keep.payment === null) return null;
  const diff = cents(monthly - keep.payment);
  if (diff >= 0) return diff === 0 ? 'The illustrated monthly figure matches the payment you entered.' : `The illustrated monthly figure is ${money(diff)} higher than the payment you entered.`;
  const totals = keep.remainingTotal !== null ? ` Total of payments: ${money(total)} over ${term} months, compared with ${money(keep.remainingTotal)} left over ${keep.remainingTerm} months on your current loan.` : ` Total of payments would be ${money(total)} over ${term} months.`;
  return `The illustrated monthly figure is ${money(-diff)} lower than the payment you entered. A lower monthly payment is not a saving by itself${keep.remainingTerm !== null && term > keep.remainingTerm ? ' — this term is longer than what is left on your loan' : ''}.${totals}`;
}

/** Fields compared when both sheets come from an exact VIN decode. Nothing outside the decoded sheets is shown. */
export const COMPARE_FIELDS: [key: string, label: string][] = [
  ['seats', 'Seats'], ['seat rows', 'Seat rows'], ['body', 'Body'], ['drivetrain', 'Drivetrain'], ['primary fuel', 'Fuel'], ['electrification', 'Electrification'],
  ['transmission', 'Transmission'], ['horsepower (NHTSA, engine HP for this VIN)', 'Horsepower'], ['adaptive cruise', 'Adaptive cruise'], ['blind spot monitor', 'Blind spot monitor'],
  ['lane keeping', 'Lane keeping'], ['forward collision warning', 'Forward collision warning'], ['backup camera', 'Backup camera'], ['keyless ignition', 'Keyless ignition'],
];
export type FeatureRow = { label: string; current: string | null; upgrade: string; differs: boolean | null };
/** Rows exist only for facts decoded from the replacement's own VIN; the current car shows a value only when its VIN was decoded too. */
export function featureDifferences(current: Record<string, string> | null, upgrade: Record<string, string> | null): FeatureRow[] {
  if (!upgrade) return [];
  return COMPARE_FIELDS.flatMap(([key, label]) => {
    const u = upgrade[key]; if (!u) return [];
    const c = current?.[key] ?? null;
    return [{ label, current: c, upgrade: u, differs: c === null ? null : c.trim().toLowerCase() !== u.trim().toLowerCase() }];
  });
}

export const SERVICE_OFFER_CATEGORIES = [['service', 'Oil change / service'], ['used_acquisition', 'Used inventory acquisition'], ['cpo_candidate', 'Potential CPO candidate'], ['upgrade_rebate', 'Upgrade rebate']] as const;
export type ServiceOfferCategory = (typeof SERVICE_OFFER_CATEGORIES)[number][0];
export type OfferRule = { condition?: 'new' | 'used' | 'certified'; make?: string; model?: string; minYear?: number; maxYear?: number };
export type OfferEligibility = { vins: string[]; rule: OfferRule | null };
export type ServiceOffer = { id: string; dealershipId: string; category: ServiceOfferCategory; title: string; terms: string; disclaimer: string; amount: number | null; eligibility: OfferEligibility | null; stacking: 'none' | 'stackable'; approved: boolean; approvedAt: string | null; startsOn: string | null; endsOn: string | null };
/** The selected replacement as the dealership's inventory records it; `condition` is the feed's own value. */
export type OfferVehicle = { dealershipId: string; vin: string | null; condition: string | null; year: number | null; make: string | null; model: string | null };
export type OfferDecision = { id: string; category: ServiceOfferCategory; title: string; terms: string; disclaimer: string; amount: number | null; status: 'applied' | 'review' | 'info'; reason: string };

const VIN = /^[A-HJ-NPR-Z0-9]{17}$/;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** 'match' | 'no' | 'unknown' (a rule field the inventory record cannot answer). Freeform copy is never read. */
function ruleMatch(e: OfferEligibility, v: OfferVehicle): 'match' | 'no' | 'unknown' {
  if (v.vin && e.vins.some(x => x.toUpperCase() === v.vin?.toUpperCase())) return 'match';
  const r = e.rule; if (!r || !Object.keys(r).length) return 'no';
  let unknown = false;
  const check = (known: boolean, ok: () => boolean) => { if (!known) { unknown = true; return true; } return ok(); };
  const cond = v.condition === 'cpo' ? 'certified' : v.condition;
  if (r.condition && !check(cond === 'new' || cond === 'used' || cond === 'certified', () => cond === r.condition)) return 'no';
  if (r.make && !check(!!v.make, () => same(v.make ?? '', r.make ?? ''))) return 'no';
  if (r.model && !check(!!v.model, () => same(v.model ?? '', r.model ?? ''))) return 'no';
  if ((r.minYear !== undefined || r.maxYear !== undefined) && !check(v.year !== null, () => (r.minYear === undefined || (v.year ?? 0) >= r.minYear) && (r.maxYear === undefined || (v.year ?? 0) <= r.maxYear))) return 'no';
  return unknown ? 'unknown' : 'match';
}
/**
 * Server-side decision for one selected replacement. Only approved, in-date, same-dealership offers are considered;
 * a rebate applies only on documented eligibility the inventory record proves, and never stacks unless every
 * matching offer is marked stackable. Anything short of that is labeled for manager review and changes no number.
 */
export function decideServiceOffers(offers: ServiceOffer[], vehicle: OfferVehicle, today: string): { offers: OfferDecision[]; rebate: number } {
  const live = offers.filter(o => o.dealershipId === vehicle.dealershipId && o.approved && !!o.approvedAt && !!o.startsOn && o.startsOn <= today && (!o.endsOn || today <= o.endsOn));
  const out: OfferDecision[] = [], candidates: ServiceOffer[] = [];
  const say = (o: ServiceOffer, status: OfferDecision['status'], reason: string) => out.push({ id: o.id, category: o.category, title: o.title, terms: o.terms, disclaimer: o.disclaimer, amount: o.amount, status, reason });
  for (const o of live) {
    if (o.category === 'service') { say(o, 'info', 'Service offer from this dealership; it does not change the numbers above.'); continue; }
    if (o.category === 'used_acquisition') { say(o, 'review', 'Depends on your current vehicle, which only the dealership can inspect and appraise.'); continue; }
    if (o.category === 'cpo_candidate') { say(o, 'review', 'Possible candidate only. No vehicle is certified until it passes the certification inspection.'); continue; }
    if (o.amount === null || !o.eligibility || (!o.eligibility.vins.length && !o.eligibility.rule)) { say(o, 'review', 'No documented eligibility rule or amount; a manager must review it. Not applied.'); continue; }
    const m = ruleMatch(o.eligibility, vehicle);
    if (m === 'unknown') say(o, 'review', 'The inventory record cannot confirm this car qualifies; a manager must review it. Not applied.');
    else if (m === 'match') candidates.push(o);
  }
  const stack = candidates.length <= 1 || candidates.every(o => o.stacking === 'stackable');
  for (const o of candidates) say(o, stack ? 'applied' : 'review', stack ? 'Approved by the dealership for this car.' : 'More than one offer matches and they do not combine; a manager chooses one. Not applied.');
  return { offers: out, rebate: stack ? cents(candidates.reduce((n, o) => n + (o.amount ?? 0), 0)) : 0 };
}
export type ServiceOfferDraft = { category: ServiceOfferCategory | ''; title: string; terms: string; disclaimer: string; amount: number | null; vins: string; rule: OfferRule; stacking: 'none' | 'stackable'; startsOn: string; endsOn: string };
export const emptyOfferDraft: ServiceOfferDraft = { category: '', title: '', terms: '', disclaimer: '', amount: null, vins: '', rule: {}, stacking: 'none', startsOn: '', endsOn: '' };
export const draftVins = (s: string) => [...new Set(s.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
/** Manager form rules: an upgrade rebate needs an amount and documented eligibility; nothing is inferred from wording. */
export function validateServiceOffer(d: ServiceOfferDraft): string[] {
  const e: string[] = [], vins = draftVins(d.vins);
  if (!d.category) e.push('Choose a category');
  if (!d.title.trim()) e.push('Add a title');
  if (!d.terms.trim()) e.push('Add the exact approved terms');
  if (!d.disclaimer.trim()) e.push('Add the required disclaimer');
  if (!d.startsOn) e.push('Add the effective start date');
  if (d.startsOn && d.endsOn && d.endsOn < d.startsOn) e.push('The end date is before the start date');
  if (d.amount !== null && (!Number.isFinite(d.amount) || d.amount < 0)) e.push('Amount must be zero or more');
  if (vins.some(v => !VIN.test(v))) e.push('Each VIN must be 17 characters');
  if (d.rule.minYear !== undefined && d.rule.maxYear !== undefined && d.rule.maxYear < d.rule.minYear) e.push('Model-year range is reversed');
  if (d.category === 'upgrade_rebate') {
    if (d.amount === null) e.push('An upgrade rebate needs an amount');
    if (!vins.length && !Object.values(d.rule).some(x => x !== undefined && x !== '')) e.push('List the eligible VINs or a matching rule');
  }
  return e;
}

const nn = z.number().finite().nonnegative().max(10_000_000).nullable();
export const comfortSchema = z.object({ kind: z.enum(['same', 'plus75', 'plus100', 'other', 'skip']), amount: nn });
/** The only trade-up data shared with the dealership, written once by the consented submission. No contact details, score or service records. */
export const tradeUpSummarySchema = z.object({
  v: z.literal(1), status: z.literal('needs_manager_review'), at: z.string().max(40),
  vehicle: z.object({ title: z.string().max(80), stock: z.string().max(40).nullable(), vin: z.string().max(17).nullable(), price: nn }),
  current: z.object({ year: z.number().int().min(1900).max(2100).nullable(), make: z.string().max(40), model: z.string().max(40), vin: z.string().max(17), miles: nn, condition: z.string().max(20), payoff: nn, payment: nn, remainingTerm: nn, improve: z.string().max(160), comfort: comfortSchema.optional() }),
  assumptions: z.object({ down: nn, tax: nn, fees: nn, apr: z.number().min(0).max(36).nullable(), term: z.number().int().min(1).max(96).nullable(), tradeValue: nn }),
  result: z.object({ kind: z.enum(['none', 'excluding_trade', 'excluding_unknowns', 'all_in']), rebate: nn, financed: nn, monthly: nn, totalOfPayments: nn, equity: z.number().finite().nullable() }),
  offers: z.array(z.object({ title: z.string().max(80), category: z.string().max(20), status: z.enum(['applied', 'review', 'info']), amount: nn })).max(4),
  missing: z.array(z.string().max(60)).max(9),
});
export type TradeUpSummary = z.infer<typeof tradeUpSummarySchema>;
export function tradeUpSummary(vehicle: { title: string; stock: string | null; vin: string | null }, c: CurrentVehicle, i: UpgradeInputs, r: KeepVsUpgrade, offers: OfferDecision[], at: string): TradeUpSummary {
  return tradeUpSummarySchema.parse({
    v: 1, status: 'needs_manager_review', at,
    vehicle: { title: vehicle.title.slice(0, 80), stock: vehicle.stock?.slice(0, 40) ?? null, vin: vehicle.vin, price: r.upgrade.price },
    current: { year: c.year, make: c.make.slice(0, 40), model: c.model.slice(0, 40), vin: c.vin, miles: c.miles, condition: c.condition, payoff: c.payoff, payment: c.payment, remainingTerm: c.remainingTerm, improve: c.improve.slice(0, 160), ...(c.comfort && c.comfort.kind !== 'skip' ? { comfort: c.comfort } : {}) },
    assumptions: { down: i.down, tax: i.tax, fees: i.fees, apr: i.apr, term: i.term, tradeValue: i.tradeValue },
    result: { kind: r.kind, rebate: r.upgrade.rebate, financed: r.upgrade.financed, monthly: r.upgrade.monthly, totalOfPayments: r.upgrade.totalOfPayments, equity: r.upgrade.equity },
    offers: offers.slice(0, 4).map(o => ({ title: o.title.slice(0, 80), category: o.category, status: o.status, amount: o.amount })),
    missing: r.missing.map(m => m.slice(0, 60)),
  });
}
export function parseTradeUpSummary(x: unknown): TradeUpSummary | null { const r = tradeUpSummarySchema.safeParse(x); return r.success ? r.data : null; }
/** One-line context for the existing team note; the numbers live in the structured summary. */
export function tradeUpInterest(s: TradeUpSummary): string {
  return `SERVICE TRADE-UP — NEEDS MANAGER REVIEW. Upgrade: ${s.vehicle.title}${s.vehicle.stock ? ` (stock ${s.vehicle.stock})` : ''}. Shopper figures are unverified; confirm appraisal, payoff, dealer terms and lender approval separately. No appointment promised.`.slice(0, 300);
}
export const TRADE_UP_DISCLOSURE = 'Illustration only, with approved credit. This is not a financing offer, approval, guaranteed payment, appraisal or trade offer. APR and term are assumptions you chose. Your trade value is your own estimate until the dealership inspects the vehicle and verifies the payoff.';
