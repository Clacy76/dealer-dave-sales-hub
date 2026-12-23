/** DealerIQ Marketplace network: pure rules and shapes shared by the server functions and screens. The database functions are the authority. */
import { z } from 'zod';
import { monthlyPayment } from '@/lib/deals/math';
import { paymentScenario } from '@/lib/dave/shopping';

export const NETWORK_TERMS_VERSION = 'draft-2026-12';
export const REQUEST_TERMS = [48, 60, 72] as const;
export const MAX_REQUEST_CARS = 5;
export const NETWORK_CODE = /^[a-f0-9]{20}$/, NETWORK_LISTING = /^[A-Za-z0-9_-]{6,64}$/, VEHICLE_TOKEN = /^[a-z0-9]{8,32}$/;
/** Email for network events is not built: rows are only held. Never tell anyone an email was sent. */
export const NETWORK_EMAIL_ENABLED = false;
export const NETWORK_EMAIL_TEMPLATES = {
  request_sent: { subject: 'A new marketplace request is waiting', body: 'A shopper asked for your best offer on a vehicle you list. Open Marketplace in DealerIQ to answer. No shopper contact details are included.' },
  offer_ready: { subject: 'A dealership answered your request', body: 'Open My Garage to compare your offers. Nothing is shared with a dealership until you choose one.' },
  offer_selected: { subject: 'A shopper chose your offer', body: 'Open Marketplace in DealerIQ to see the shopper\'s name and email, shared with their permission.' },
} as const;

/** Exact https origins the marketplace may send visitors from and be returned to. Empty until the second build is verified. */
export const NETWORK_RETURN_ORIGINS: readonly string[] = [];
export type Bridge = { ref: string | null; v: string | null; listing: string | null; back: string | null };
/** Only opaque public references are read from the address; a return address is kept only for an exact allowlisted https origin. */
export function bridgeParams(s: Record<string, unknown>, origins: readonly string[] = NETWORK_RETURN_ORIGINS): Bridge {
  const str = (k: string, re: RegExp) => { const v = s[k]; return typeof v === 'string' && re.test(v) ? v : null; };
  let back: string | null = null;
  const b = s['back'];
  if (typeof b === 'string' && b.length <= 500) { try { const u = new URL(b); if (u.protocol === 'https:' && !u.username && !u.password && origins.includes(u.origin)) back = u.toString(); } catch { /* not an address */ } }
  const v = str('v', VEHICLE_TOKEN);
  return { ref: str('ref', NETWORK_CODE), v, listing: v ? null : str('listing', NETWORK_LISTING), back };
}
export const shareLink = (origin: string, code: string) => `${origin.replace(/\/$/, '')}/network?ref=${code}`;

const money = z.number().finite().nonnegative().max(10_000_000);
export const MIN_EMPLOYEES = 10;
/** Name and role are optional: blank is saved as nothing, never a made-up value. */
const optionalText = z.union([z.literal(''), z.string().trim().min(2).max(80)]);
export const enrollSchema = z.object({
  kind: z.enum(['employer', 'lender']), name: z.string().trim().min(2).max(120), contactName: optionalText, contactRole: optionalText,
  employees: z.number().int().min(MIN_EMPLOYEES).max(5_000_000).nullable(), applyUrl: z.union([z.literal(''), z.string().url().startsWith('https://').max(300)]), attest: z.literal(true),
}).strict().refine(v => v.kind !== 'employer' || v.employees !== null, 'The employer network is for organizations with 10 or more employees');
/** A whole number typed by the contact; anything else (blank, a range, "about 50") is not a headcount. */
export const parseEmployees = (v: string): number | null => (/^\d{1,7}$/.test(v.trim()) ? Number(v.trim()) : null);
const PERSONAL_EMAIL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|proton|protonmail|gmx|mail)\.[a-z.]+$/i;
/** A hint for the administrator reviewing an enrollment; never an automatic decision. */
export const isPersonalEmail = (email: string | null | undefined) => !!email && PERSONAL_EMAIL.test(email.trim());
/** Strict on purpose: a request has no place for a name, email, phone, credit score or any other extra field. */
export const prefsSchema = z.object({
  financing: z.enum(['cash', 'dealer', 'credit_union', 'undecided']), timing: z.enum(['this_week', 'this_month', 'later']),
  term: z.union([z.literal(48), z.literal(60), z.literal(72)]).nullable(), down: money.max(1_000_000), budgetPayment: money.max(100_000).nullable(),
  trade: z.object({ year: z.number().int().min(1950).max(2100).nullable(), make: z.string().trim().max(40), model: z.string().trim().max(40), payoff: money.nullable() }).strict().nullable(),
  altOk: z.boolean(),
}).strict();
export type RequestPrefs = z.infer<typeof prefsSchema>;
export const answerSchema = z.object({
  price: money.positive(), fees: money, tax: money, protection: z.string().trim().max(120), protectionPrice: money, down: money, tradeAllowance: money.nullable(),
  funding: z.enum(['dealer', 'cash', 'credit_union', 'outside_lender']), term: z.number().int().min(12).max(96).nullable(), apr: z.number().min(0).max(36).nullable(),
  conditions: z.string().trim().max(600), expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), stock: z.string().trim().max(60),
}).strict().refine(v => v.funding !== 'dealer' || (v.apr !== null && v.term !== null), 'Enter the APR and term for dealer financing');
export type Answer = z.infer<typeof answerSchema>;
export const METHODS = ['cash', 'credit_union', 'outside_lender', 'dealer_financing'] as const;
export const dealerSettingsSchema = z.object({
  participate: z.boolean(), consent: z.boolean(), acceptsRequests: z.boolean(), outsideFinancing: z.enum(['yes', 'no', 'unknown']), methods: z.array(z.enum(METHODS)).max(4), cuFriendly: z.boolean(), altFinancing: z.boolean(),
}).strict().refine(v => !v.participate || v.consent, 'Confirm the dealership is authorized to display this inventory');
export type DealerSettings = z.infer<typeof dealerSettingsSchema>;

const n = z.coerce.number(), nn = n.nullable();
const offerSchema = z.object({
  id: z.string(), kind: z.enum(['offer', 'counter']), title: z.string(), stock: z.string().nullable(), price: n, fees: n, tax: n, protection: z.string().nullable(), protection_price: n, otd: n, down: n,
  trade_allowance: nn, funding: z.enum(['dealer', 'cash', 'credit_union', 'outside_lender']), term: nn, apr: nn, conditions: z.string(), expires_on: z.string(), expired: z.boolean(),
});
export type Offer = z.infer<typeof offerSchema>;
const requestsSchema = z.array(z.object({
  id: z.string(), status: z.enum(['open', 'selected', 'withdrawn', 'expired']), financing: z.string(), term: nn, down: n, budget_payment: nn, created_at: z.string(),
  rows: z.array(z.object({ id: z.string(), dealer: z.string(), title: z.string(), stock: z.string().nullable(), token: z.string(), status: z.string(), offer: offerSchema.nullable() })),
}));
export type ShopperRequest = z.infer<typeof requestsSchema>[number];
const inboxSchema = z.array(z.object({
  id: z.string(), created_at: z.string(), title: z.string(), stock: z.string().nullable(), vin: z.string().nullable(), status: z.string(), financing: z.string(), timing: z.string(), term: nn, down: n, budget_payment: nn,
  trade: z.object({ year: nn.optional(), make: z.string().optional(), model: z.string().optional(), payoff: nn.optional() }).nullable(), offers: z.array(offerSchema),
  contact: z.object({ name: z.string().nullable(), email: z.string().nullable() }).nullable(),
}));
export type InboxRow = z.infer<typeof inboxSchema>[number];
const dealerSchema = z.object({ status: z.enum(['off', 'active', 'withdrawn']), consent_at: z.string().nullable(), accepts_requests: z.boolean(), outside_financing: z.enum(['yes', 'no', 'unknown']), methods: z.array(z.enum(METHODS)), cu_friendly: z.boolean(), alt_financing: z.boolean(), plan: z.string(), cap: n, used: n, listed: n });
export type DealerView = z.infer<typeof dealerSchema>;
const orgsSchema = z.array(z.object({ id: z.string(), kind: z.enum(['employer', 'lender']), name: z.string(), status: z.enum(['pending', 'approved', 'rejected', 'revoked']), code: z.string().nullable().optional(), signups: nn.optional(), requests: nn.optional(),
  contact_name: z.string().nullable().optional(), contact_role: z.string().nullable().optional(), contact_email: z.string().nullable().optional(), employee_count: nn.optional(), apply_url: z.string().nullable().optional(),
  created_at: z.string().optional(), attributed: n.optional(), same_name: n.optional() }));
const totalsSchema = z.object({ pending: n, approved: n, reach: n, attributed: n });
export type NetworkTotals = z.infer<typeof totalsSchema>;
const NO_TOTALS: NetworkTotals = { pending: 0, approved: 0, reach: 0, attributed: 0 };
export type NetworkOrg = z.infer<typeof orgsSchema>[number];
const sendSchema = z.object({ request: z.string().nullable(), repeat: z.boolean(), results: z.array(z.object({ token: z.string(), sent: z.boolean(), reason: z.string().optional() })) });
export type SendResult = z.infer<typeof sendSchema>;
const read = <T>(s: z.ZodType<T>, v: unknown, empty: T): T => { const r = s.safeParse(v); return r.success ? r.data : empty; };
/** Anything the database returns in an unexpected shape is dropped rather than guessed. */
export const readRequests = (v: unknown) => read(requestsSchema, v, []);
export const readInbox = (v: unknown) => read(inboxSchema, v, []);
export const readDealer = (v: unknown): DealerView | null => read(dealerSchema.nullable(), v, null);
export const readOrgs = (v: unknown) => read(orgsSchema, v, []);
/** The administrator's view: company totals plus every enrollment. */
export const readAdmin = (v: unknown) => read(z.object({ totals: totalsSchema, orgs: orgsSchema }), v, { totals: NO_TOTALS, orgs: [] });
export const readSend = (v: unknown): SendResult | null => read(sendSchema.nullable(), v, null);
export const readNames = (v: unknown) => read(z.array(z.string()), v, []);
export const readPublicOrg = (v: unknown) => read(z.object({ kind: z.enum(['employer', 'lender']), name: z.string(), apply_url: z.string().startsWith('https://').nullable() }).nullable(), v, null);
export const readPublicCar = (v: unknown) => read(z.object({ token: z.string().regex(VEHICLE_TOKEN), title: z.string().nullable(), dealer: z.string() }).nullable(), v, null);

const r2 = (x: number) => Math.round(x * 100) / 100;
/** One offer's numbers from the dealer's own figures. A payment exists only for dealer financing at the dealer's stated APR and term; nothing is assumed otherwise. */
export function offerMath(o: Pick<Offer, 'otd' | 'down' | 'trade_allowance' | 'funding' | 'term' | 'apr'>) {
  const due = r2(Math.max(0, o.otd - o.down - (o.trade_allowance ?? 0)));
  if (o.funding !== 'dealer' || o.apr === null || o.term === null) return { due, payment: null, interest: null, totalCost: r2(o.down + due), beforeOwnLender: o.funding !== 'cash' };
  const payment = monthlyPayment(due, o.apr, o.term);
  return { due, payment, interest: r2(Math.max(0, payment * o.term - due)), totalCost: r2(o.down + payment * o.term), beforeOwnLender: false };
}
/** Neutral order for the shopper: unexpired first, then lowest total cost. "Fits" compares only a known payment with the shopper's own stated budget. */
export function compareOffers<T extends { offer: Offer }>(rows: T[], budgetPayment: number | null) {
  return rows.map(r => { const m = offerMath(r.offer); return { ...r, math: m, fits: budgetPayment === null || m.payment === null ? null : m.payment <= budgetPayment }; })
    .sort((a, b) => Number(a.offer.expired) - Number(b.offer.expired) || a.math.totalCost - b.math.totalCost || a.offer.id.localeCompare(b.offer.id));
}
/** The shopper's own example before any dealer answers: shown only when they typed an example rate; taxes and fees are unknown, so it is never complete. */
export function requestEstimate(price: number | null, down: number, term: number | null, exampleApr: number | null) {
  if (price === null || price <= 0 || term === null || exampleApr === null) return null;
  try { const s = paymentScenario({ price, down, apr: exampleApr, term, tax: null, fees: null, target: null, tradeEquity: null }); return { payment: s.payment, complete: s.complete }; } catch { return null; }
}
export const capView = (cap: number, used: number) => ({ remaining: Math.max(0, cap - used), full: used >= cap });
/** Partner totals under five are withheld by the database and shown as such. */
export const totalText = (v: number | null | undefined) => (typeof v === 'number' ? String(v) : 'Fewer than 5');
export const REFUSAL: Record<string, string> = {
  not_saved: 'This car is not in your garage.', not_available: 'This car is not open to requests right now.', no_requests: 'This dealership is not taking requests.', dealer_full: 'This dealership has reached its request limit for this month.',
};
export const refusalText = (reason: string | undefined) => (reason && REFUSAL[reason]) || 'This car could not be included.';
const KNOWN = /Verify your email|Confirm |Choose one to five|three open requests|employer network is for|waiting for review|Agree to share|no longer available|is closed|not on your current listed|expiration within 30|Enter the |not available to you|has not joined|Two-step verification/i;
/** Only the database's own plain refusals are passed through. */
export const networkError = (message: string | undefined, fallback: string) => (message && KNOWN.test(message) ? message : fallback);
export const usd = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: v % 1 ? 2 : 0 });
