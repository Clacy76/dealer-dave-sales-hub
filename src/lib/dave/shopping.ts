import { monthlyPayment } from '@/lib/deals/math';
import { matchesBody } from './needs';
import { rankComparables, DEFAULT_AGING_DAYS, type InventorySort } from './aging';

export type ShoppingEntry = { kind: 'vehicle' | 'sign' | 'card'; access: string };
export type ShoppingFilters = { text: string; minSeats: number | null; body: string; maxPrice: number | null; maxMileage: number | null; sort?: InventorySort | undefined; color?: string | undefined; colorFlexible?: boolean | undefined; requiredFeatures?: string[] | undefined; towRequired?: boolean | undefined };
export const emptyShoppingFilters: ShoppingFilters = { text: '', minSeats: null, body: '', maxPrice: null, maxMileage: null };
export type ShoppingVehicle = { token: string; title: string; vin: string | null; stock: string | null; price: number | null; mileage: number | null; seats: number | null; body: string | null; photo: string | null; lastSeen: string | null; daysInStock?: number | null; color?: string | null; features?: string[]; towingVerified?: boolean };
export type ScopedVehicle = ShoppingVehicle & { dealerId: string; status: string; missing: string | null; publicVisible: boolean };

/** A scope is supplied by a verified entry, never by a shopper-provided tenant id. */
export function filterShoppingInventory(rows: ScopedVehicle[], dealerId: string, f: ShoppingFilters, threshold = DEFAULT_AGING_DAYS): ScopedVehicle[] {
  const terms = f.text.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = rows.filter(v => v.dealerId === dealerId && v.status === 'available' && !v.missing && v.publicVisible
    && (f.minSeats === null || (v.seats !== null && v.seats >= f.minSeats))
    && (!f.body || matchesBody(f.body, v))
    && (f.maxPrice === null || (v.price !== null && v.price <= f.maxPrice))
    && (f.maxMileage === null || (v.mileage !== null && v.mileage <= f.maxMileage))
    && (!f.color || f.colorFlexible || (v.color ?? '').toLowerCase().includes(f.color.toLowerCase()))
    && (!f.towRequired || v.towingVerified === true || matchesBody('truck', v)) // pickups stay as towing-to-verify options
    && (f.requiredFeatures ?? []).every(feature => (v.features ?? []).some(x => x.toLowerCase() === feature.toLowerCase()))
    && terms.every(t => `${v.title} ${v.vin ?? ''} ${v.stock ?? ''} ${v.body ?? ''} ${(v.features ?? []).join(' ')}`.toLowerCase().includes(t)));
  return rankComparables(matches, threshold, f.sort);
}

export function shoppingFiltersFromMessage(message: string, previous = emptyShoppingFilters): ShoppingFilters {
  const f = { ...previous }, m = message.toLowerCase();
  if (/clear filters|any vehicle|start over/.test(m)) return { ...emptyShoppingFilters };
  if (/alternative|something else|other cars/.test(m)) f.text = ''; // Never silently clear body/seating/budget must-haves.
  const seats = m.match(/(?:at least|minimum|need)?\s*(\d+)\s*(?:seats|passengers|people|riders)/);
  if (seats?.[1]) f.minSeats = Number(seats[1]);
  if (/three.row|3.row/.test(m)) f.minSeats = Math.max(6, f.minSeats ?? 0);
  const body = m.match(/\b(suv|sedan|truck|pickup|minivan|coupe|convertible|wagon)s?\b/) ?? m.match(/\b(sed[aá]n|troca|camioneta pickup|miniv[aá]n|cup[eé]|convertible)(?:es|s)?\b/)?.map(x => ({ 'sedán': 'sedan', sedan: 'sedan', troca: 'truck', 'camioneta pickup': 'truck', 'minivan': 'minivan', 'miniván': 'minivan', 'cupe': 'coupe', 'cupé': 'coupe', convertible: 'convertible' } as Record<string, string>)[x] ?? x) as RegExpMatchArray | undefined ?? null;
  if (/\b(?:doesn'?t|does not|don'?t) (?:have|need) to be a (?:truck|pickup)\b|\bnot a truck\b|\bno truck\b/.test(m)) f.body = '';
  else if (body?.[1] && body[1] !== f.body) { f.body = body[1] === 'pickup' ? 'truck' : body[1]; f.text = ''; } // new body style drops the old model keyword (e.g. regal)
  if (/\btow/.test(m) && /\d/.test(m) && !/(?:don'?t|no longer|not) (?:need|have) to tow|no towing/.test(m) && !f.body) { f.body = 'truck'; f.text = ''; }
  const miles = m.match(/(?:under|below|less than|menos de|por debajo de)\s*(\d[\d,]*)\s*(k)?\s*(?:miles|mi|millas)\b/);
  if (miles?.[1]) f.maxMileage = Number(miles[1].replace(/,/g, '')) * (miles[2] ? 1000 : 1);
  const price = m.match(/(?:under|below|up to|budget(?: is| of)?|menos de|por debajo de|hasta|m[aá]ximo(?: de)?|presupuesto(?: es)?(?: de)?)\s*\$?\s*(\d[\d,]*)\s*(k)?\b(?!\s*(?:miles|mi|millas|a month|per month|monthly|al mes|mensual))/);
  if (price?.[1] && !miles && !/monthly|per month|payment|al mes|mensual|pago/.test(m)) f.maxPrice = Number(price[1].replace(/,/g, '')) * (price[2] ? 1000 : 1);
  const names = m.match(/\b(buick|regal|ford|expedition|dodge|durango|jeep|wrangler|bmw|x5|mercedes|c300|toyota|honda|chevrolet|volkswagen|hybrid|electric|awd|4wd)\b/g);
  if (names?.length) f.text = [...new Set(names)].join(' ');
  const color = m.match(/\b(red|blue|black|white|silver|gray|grey|green|yellow)\b/);
  if (color?.[1]) { f.color = color[1]; f.colorFlexible = false; }
  if (/\b(any|another|different|other) colou?r (?:is |would be )?(?:fine|okay|ok|works)|\bcolou?r (?:is )?(?:flexible|doesn'?t matter)/.test(m)) f.colorFlexible = true;
  if (/\b(?:must|required|need|have to have)\b/.test(m)) {
    const features = m.match(/\b(awd|4wd|heated seats|leather seats|sunroof|blind spot monitoring|third row)\b/g);
    if (features) f.requiredFeatures = [...new Set([...(f.requiredFeatures ?? []), ...features])];
  }
  if (/\btow(?:ing)?\b/.test(m) && !/\bno towing|don'?t need to tow|no longer need to tow/.test(m)) f.towRequired = true;
  if (/\bno towing|don'?t need to tow|no longer need to tow/.test(m)) f.towRequired = false;
  if (/cheapest|lowest price|price low to high/.test(m)) f.sort = 'price_asc';
  if (/highest price|price high to low/.test(m)) f.sort = 'price_desc';
  if (/oldest first|longest in stock/.test(m)) f.sort = 'aged';
  return f;
}

/** Explicit yes to a color-flexibility question changes color only, never other must-haves. */
export function shoppingFiltersFromMessages(messages: { role: string; body: string }[], initial = emptyShoppingFilters): ShoppingFilters {
  let f = { ...initial }, previous = '';
  for (const m of messages) {
    if (m.role !== 'customer' && m.role !== 'user') { previous = m.body; continue; }
    f = shoppingFiltersFromMessage(m.body, f);
    if (/would you consider another color/i.test(previous) && /^(yes|sure|yeah|yep|okay|ok)\b/i.test(m.body.trim())) f.colorFlexible = true;
    previous = '';
  }
  return f;
}

export function entryOpening(kind: ShoppingEntry['kind'], dealer: string, title?: string, salesperson?: string) {
  return kind === 'vehicle' ? `I'm Dave at ${dealer}. You're looking at ${title ?? 'the scanned vehicle'}. What would you like to know?`
    : kind === 'card' ? `I'm Dave at ${dealer}, connected through ${salesperson ?? 'your salesperson'}'s card. What brings you in today?`
    : `I'm Dave at ${dealer}. What brings you in today?`;
}
export function selectedVehicleToken(messages: { role: string; body: string }[], original: string): string {
  for (const m of [...messages].reverse()) {
    if (m.role !== 'customer') continue;
    const match = m.body.match(/^\[Vehicle selection: ([a-f0-9]{16})\]/);
    if (match?.[1]) return match[1];
  }
  return original;
}
export function redactCreditScore(message: string): string {
  return message.replace(/\b((?:credit|fico|beacon)(?:\s+(?:score|band))?(?:\s+is)?\s*[:=]?\s*)[3-8]\d{2}\b/gi, '$1[optional score not retained]');
}
export function serviceDiscovery(message: string): string | null {
  return /\b(?:in|here for|waiting (?:in|for))\s+(?:the\s+)?service\b/i.test(message)
    ? "Happy to help while you wait, with no pressure to upgrade. What vehicle are you driving now?" : null;
}
export type PaymentAssumptions = { price: number; down: number; tradeEquity: number | null; tax: number | null; fees: number | null; apr: number; term: number; target: number | null };
export function paymentScenario(i: PaymentAssumptions) {
  const amounts = [i.price, i.down, i.apr, i.tax ?? 0, i.fees ?? 0, i.target ?? 0];
  if (amounts.some(n => !Number.isFinite(n) || n < 0) || i.apr > 36 || !Number.isInteger(i.term) || i.term < 1 || i.term > 96 || (i.tradeEquity !== null && !Number.isFinite(i.tradeEquity))) throw new Error('Enter valid scenario assumptions');
  const financed = Math.round(Math.max(0, i.price + (i.tax ?? 0) + (i.fees ?? 0) - i.down - (i.tradeEquity ?? 0)) * 100) / 100;
  const payment = monthlyPayment(financed, i.apr, i.term);
  return { financed, payment, withinTarget: i.target === null ? null : payment <= i.target, complete: i.tax !== null && i.fees !== null, tradeAssumed: i.tradeEquity !== null };
}
export function maxScenarioPrice(i: Omit<PaymentAssumptions, 'price'>): number | null {
  if (i.target === null) return null;
  paymentScenario({ ...i, price: 0 });
  const r = i.apr / 1200;
  const principal = r === 0 ? i.target * i.term : i.target * (1 - Math.pow(1 + r, -i.term)) / r;
  return Math.max(0, Math.floor(principal + i.down + (i.tradeEquity ?? 0) - (i.tax ?? 0) - (i.fees ?? 0)));
}
export const PAYMENT_DISCLOSURE = 'With approved credit. This is not final approval. Illustrative estimate only; subject to lender approval. Not a financing offer or guaranteed payment/eligibility. Unknown taxes/fees are excluded. Trade equity is a customer assumption, not a verified appraisal or payoff. No credit pull or application.';
/** Store-level counts of customer-visible available cars, so Dave never says "none" when a filter emptied SHOPPING. */
export function storeBodyCounts(rows: ScopedVehicle[], dealerId: string) {
  const eligible = rows.filter(v => v.dealerId === dealerId && v.status === 'available' && !v.missing && v.publicVisible);
  const out: Record<string, number> = { total: eligible.length };
  for (const b of ['truck', 'suv', 'sedan', 'coupe', 'minivan', 'convertible']) out[b] = eligible.filter(v => matchesBody(b, v)).length;
  return out;
}
