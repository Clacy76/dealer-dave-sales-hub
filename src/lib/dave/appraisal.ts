/**
 * "Get an offer while I wait" (service signs): shopper request, staff desk workflow and what the shopper may see.
 * Pure rules only; no model calls. The appraisal offer is a manager-entered amount released on purpose, kept apart
 * from payoff, equity, payment illustrations and any finance approval. No credit score exists anywhere in this module.
 */
import { z } from 'zod';
import { comfortSchema, keepVsUpgrade, money, COMFORT_CHOICES, type Comfort, type ComfortKind, type CurrentVehicle, type TradeUpCondition } from './trade-up';

export const APPRAISAL_INTENTS = [['sell', 'Sell it'], ['trade', 'Trade it in'], ['both', 'Open to either']] as const;
export type AppraisalIntent = (typeof APPRAISAL_INTENTS)[number][0];
const DELTA: Partial<Record<ComfortKind, number>> = { same: 0, plus75: 75, plus100: 100 };
/** The most the shopper said they are comfortable paying each month, or null when they skipped or it cannot be known. */
export function comfortMax(payment: number | null, c: Comfort | null | undefined): number | null {
  if (!c || c.kind === 'skip') return null;
  if (c.kind === 'other') return c.amount;
  const d = DELTA[c.kind]; return payment === null || d === undefined ? null : payment + d;
}
export { COMFORT_CHOICES, comfortSchema, type Comfort, type ComfortKind };
export const comfortLabel = (c: Comfort | null | undefined) => !c || c.kind === 'skip' ? 'Not given' : c.kind === 'other' ? (c.amount === null ? 'Not given' : `${money(c.amount)}/mo`) : COMFORT_CHOICES.find(x => x[0] === c.kind)?.[1] ?? 'Not given';

const nn = z.number().finite().nonnegative().max(10_000_000).nullable();
/** The only appraisal data the shopper shares, once, with consent. Shopper-reported; no contact details, score or service records. */
export const appraisalRequestSchema = z.object({
  v: z.literal(1), status: z.literal('needs_appraisal'), at: z.string().max(40), intent: z.enum(['sell', 'trade', 'both']),
  vehicle: z.object({ year: z.number().int().min(1900).max(2100).nullable(), make: z.string().max(40), model: z.string().max(40), vin: z.string().max(17), miles: nn, condition: z.string().max(20) }),
  roRef: z.string().max(30), location: z.string().max(60),
  budget: z.object({ payment: nn, payoff: nn, remainingTerm: nn, comfort: comfortSchema }).nullable(),
  introOptIn: z.boolean(),
});
export type AppraisalRequest = z.infer<typeof appraisalRequestSchema>;
export type AppraisalInput = { intent: AppraisalIntent; year: number | null; make: string; model: string; vin: string; miles: number | null; condition: TradeUpCondition; roRef: string; location: string; budget: { payment: number | null; payoff: number | null; remainingTerm: number | null; comfort: Comfort } | null; introOptIn: boolean };
export function appraisalRequest(i: AppraisalInput, at: string): AppraisalRequest {
  return appraisalRequestSchema.parse({ v: 1, status: 'needs_appraisal', at, intent: i.intent, vehicle: { year: i.year, make: i.make.slice(0, 40), model: i.model.slice(0, 40), vin: i.vin, miles: i.miles, condition: i.condition }, roRef: i.roRef.slice(0, 30), location: i.location.slice(0, 60), budget: i.budget, introOptIn: i.introOptIn });
}
export function parseAppraisalRequest(x: unknown): AppraisalRequest | null { const r = appraisalRequestSchema.safeParse(x); return r.success ? r.data : null; }
const INTENT_NOTE: Record<AppraisalIntent, string> = { sell: 'sell only, no replacement needed', trade: 'trade toward another car', both: 'sell or trade' };
export function appraisalInterest(r: AppraisalRequest): string {
  const car = [r.vehicle.year, r.vehicle.make, r.vehicle.model].filter(Boolean).join(' ') || 'vehicle not described';
  return `SERVICE OFFER WHILE I WAIT — NEEDS APPRAISAL (${INTENT_NOTE[r.intent]}). ${car}${r.location ? `. Waiting: ${r.location}` : ''}. Shopper-reported details only; no amount promised. ${r.introOptIn ? 'Salesperson introduction OK.' : 'No salesperson introduction or appointment without the shopper asking.'}`.slice(0, 300);
}

/** One recipient only: the configured used-car manager/director when they are an active manager of this store, otherwise the first desk manager. */
export type DeskStaff = { id: string; dealerId: string; active: boolean; manager: boolean; owner?: boolean };
export function appraisalRecipient(dealerId: string, staff: DeskStaff[], usedCarManagerId: string | null): { id: string; via: 'used_car' | 'desk' } | null {
  const ok = staff.filter(s => s.dealerId === dealerId && s.active && s.manager);
  const used = usedCarManagerId ? ok.find(s => s.id === usedCarManagerId) : undefined;
  if (used) return { id: used.id, via: 'used_car' };
  const desk = ok.find(s => s.owner) ?? ok[0];
  return desk ? { id: desk.id, via: 'desk' } : null;
}

export const OFFER_TYPES = [['purchase', 'Purchase offer (sell to us)'], ['trade', 'Trade-in allowance'], ['either', 'Good for sale or trade']] as const;
export type OfferType = (typeof OFFER_TYPES)[number][0];
export type OfferDraft = { amount: number | null; type: OfferType | ''; conditions: string; expiresOn: string };
export type ReleasedOffer = { amount: number; type: OfferType; conditions: string; expiresOn: string | null; releasedAt: string; by: string };
export type Fit = { status: 'fits' | 'above' | 'need_info'; gap: number; reason: string };
export type Proposal = {
  status: 'held' | 'approved' | 'no_fit' | 'escalated'; vehicle: { token: string; title: string; stock: string | null; price: number } | null;
  discount: number; down: number; tax: number | null; fees: number | null; apr: number | null; term: number | null; payoff: number | null;
  equity: number | null; financed: number | null; monthly: number | null; totalOfPayments: number | null; fit: Fit; note: string; approvedAt: string | null;
};
export type AppraisalCase = { id: string; dealerId: string; chatId: string; status: 'requested' | 'claimed' | 'released'; assignedTo: string | null; claimedBy: string | null; request: AppraisalRequest; draft: OfferDraft; released: ReleasedOffer | null; notes: string; photos: string[]; proposal: Proposal | null; repId: string | null };
export type Actor = { id: string; dealerId: string; manager: boolean };
export const emptyDraft: OfferDraft = { amount: null, type: '', conditions: '', expiresOn: '' };
export function newCase(id: string, dealerId: string, chatId: string, request: AppraisalRequest, assignedTo: string | null): AppraisalCase {
  return { id, dealerId, chatId, status: 'requested', assignedTo, claimedBy: null, request, draft: emptyDraft, released: null, notes: '', photos: [], proposal: null, repId: null };
}
function guard(c: AppraisalCase, a: Actor, claimed = true) {
  if (a.dealerId !== c.dealerId || !a.manager) throw new Error('Only a manager at this dealership can work this appraisal.');
  if (claimed && c.claimedBy !== a.id) throw new Error(c.claimedBy ? 'Another manager has claimed this appraisal.' : 'Claim this appraisal first.');
}
export function claimCase(c: AppraisalCase, a: Actor): AppraisalCase {
  guard(c, a, false);
  if (c.claimedBy && c.claimedBy !== a.id) throw new Error('Another manager has claimed this appraisal.');
  return c.claimedBy ? c : { ...c, claimedBy: a.id, status: c.status === 'requested' ? 'claimed' : c.status };
}
/** Draft amount, conditions and private notes. Nothing here reaches the shopper. */
export function saveDraft(c: AppraisalCase, a: Actor, draft: OfferDraft, notes: string): AppraisalCase { guard(c, a); return { ...c, draft: { ...draft, conditions: draft.conditions.slice(0, 300) }, notes: notes.slice(0, 2000) }; }
/** Private appraisal photos stay in this store's restricted folder and are never part of what the shopper sees. */
export function addPhoto(c: AppraisalCase, a: Actor, path: string): AppraisalCase {
  guard(c, a);
  if (!path.startsWith(`${c.dealerId}/`) || path.includes('..')) throw new Error('Photos must be saved in this dealership’s private folder.');
  if (c.photos.length >= 8) throw new Error('Up to 8 photos per appraisal.');
  return { ...c, photos: [...c.photos, path] };
}
export function draftErrors(d: OfferDraft, today: string): string[] {
  const e: string[] = [];
  if (d.amount === null || !Number.isFinite(d.amount) || d.amount <= 0) e.push('Enter the offer amount');
  if (!d.type) e.push('Choose the offer type');
  if (d.expiresOn && d.expiresOn < today) e.push('The expiry date has passed');
  return e;
}
/** The explicit release: only now does the exact amount, type, conditions and expiry become visible to the original session. */
export function releaseOffer(c: AppraisalCase, a: Actor, now: Date): AppraisalCase {
  guard(c, a);
  const e = draftErrors(c.draft, now.toISOString().slice(0, 10));
  if (e.length || c.draft.amount === null || !c.draft.type) throw new Error(`${e.join('. ')}. Nothing was released.`);
  return { ...c, status: 'released', released: { amount: c.draft.amount, type: c.draft.type, conditions: c.draft.conditions.trim(), expiresOn: c.draft.expiresOn || null, releasedAt: now.toISOString(), by: a.id } };
}

/** Internal desk read: does the worked upgrade fit what the shopper said they are comfortable with? Never shown to the shopper. */
export function budgetFit(max: number | null, monthly: number | null): Fit {
  if (max === null) return { status: 'need_info', gap: 0, reason: 'The customer did not give a comfortable monthly amount.' };
  if (monthly === null) return { status: 'need_info', gap: 0, reason: 'Appraisal, car, APR or term is still missing, so there is no payment to compare.' };
  const gap = Math.round((monthly - max) * 100) / 100;
  return gap <= 0 ? { status: 'fits', gap: 0, reason: `Within the customer’s ${money(max)}/mo comfort.` } : { status: 'above', gap, reason: `${money(gap)}/mo above the customer’s ${money(max)}/mo comfort.` };
}
export type ProposalInput = { vehicle: Proposal['vehicle']; discount: number; down: number; tax: number | null; fees: number | null; apr: number | null; term: number | null; payoff: number | null };
/**
 * Desk worksheet for one selected eligible car, from the manager's appraisal amount and the manager's own figures.
 * Always saved as held: recomputing (for example after approving a discount) puts it back on hold, and nothing
 * is shown to the shopper until approveProposal. No discount, rate or term is chosen automatically.
 */
export function workProposal(c: AppraisalCase, a: Actor, i: ProposalInput): AppraisalCase {
  guard(c, a);
  const b = c.request.budget, appraisal = c.released?.amount ?? c.draft.amount;
  if (i.vehicle && (!Number.isFinite(i.discount) || i.discount < 0 || i.discount > i.vehicle.price)) throw new Error('Discount must be between zero and the listed price.');
  const payoff = i.payoff ?? b?.payoff ?? null;
  const current: CurrentVehicle = { year: c.request.vehicle.year, make: c.request.vehicle.make, model: c.request.vehicle.model, vin: '', miles: null, condition: '', payoff, payment: b?.payment ?? null, remainingTerm: b?.remainingTerm ?? null, improve: '' };
  const r = keepVsUpgrade(current, i.vehicle ? i.vehicle.price - i.discount : null, { down: i.down, tax: i.tax, fees: i.fees, apr: i.apr, term: i.term, tradeValue: appraisal }, 0);
  if (r.error) throw new Error(r.error);
  const monthly = r.kind === 'none' || r.kind === 'excluding_trade' ? null : r.upgrade.monthly;
  const longer = i.term !== null && b?.remainingTerm !== null && b?.remainingTerm !== undefined && i.term > b.remainingTerm;
  const note = [r.kind === 'excluding_unknowns' ? 'Taxes or fees are not entered, so this is not an all-in figure.' : '', longer ? 'This term is longer than the months left on the current loan; a lower payment from a longer term is not a saving.' : ''].filter(Boolean).join(' ');
  return { ...c, proposal: { status: 'held', vehicle: i.vehicle, discount: i.vehicle ? i.discount : 0, down: i.down, tax: i.tax, fees: i.fees, apr: i.apr, term: i.term, payoff, equity: r.upgrade.equity, financed: monthly === null ? null : r.upgrade.financed, monthly, totalOfPayments: monthly === null ? null : r.upgrade.totalOfPayments, fit: budgetFit(comfortMax(b?.payment ?? null, b?.comfort), monthly), note, approvedAt: null } };
}
/** Desk decision on the held proposal. Only 'approve' makes it visible, and only with a released appraisal and a complete payment. */
export function decideProposal(c: AppraisalCase, a: Actor, action: 'approve' | 'no_fit' | 'escalate', now: Date): AppraisalCase {
  guard(c, a);
  if (!c.proposal) throw new Error('Work the numbers first.');
  if (action !== 'approve') return { ...c, proposal: { ...c.proposal, status: action === 'no_fit' ? 'no_fit' : 'escalated', approvedAt: null } };
  if (!c.released) throw new Error('Release the appraisal offer before approving an upgrade proposal.');
  if (!c.proposal.vehicle || c.proposal.monthly === null || c.proposal.tax === null || c.proposal.fees === null) throw new Error('The proposal needs a selected car, taxes, fees, APR and term before the customer can see it.');
  return { ...c, proposal: { ...c.proposal, status: 'approved', approvedAt: now.toISOString() } };
}
/** A manager may name a salesperson from this store; nobody contacts the shopper unless the shopper opted in. */
export function designateRep(c: AppraisalCase, a: Actor, repId: string | null, storeStaff: string[]): AppraisalCase {
  guard(c, a);
  if (repId !== null && !storeStaff.includes(repId)) throw new Error('Choose a salesperson from this dealership.');
  return { ...c, repId };
}
export const introAllowed = (c: Pick<AppraisalCase, 'request'>) => c.request.introOptIn === true;

export type CustomerOffer = { amount: number; type: OfferType; conditions: string; expiresOn: string | null; releasedAt: string };
export type CustomerProposal = { title: string; stock: string | null; price: number; discount: number; down: number; tax: number; fees: number; apr: number; term: number; payoff: number | null; equity: number | null; financed: number; monthly: number; totalOfPayments: number; note: string };
export type CustomerView = { status: 'waiting' | 'released' | 'expired'; offer: CustomerOffer | null; proposal: CustomerProposal | null };
/**
 * Exactly what the original session may see: the released offer, and an upgrade proposal only after desk approval.
 * Drafts, notes, photos, the fit read, staff names and anything for another chat or store are never returned.
 */
export function customerView(c: AppraisalCase | null, chatId: string, dealerId: string, today: string): CustomerView | null {
  if (!c || c.chatId !== chatId || c.dealerId !== dealerId) return null;
  const r = c.released;
  if (!r) return { status: 'waiting', offer: null, proposal: null };
  if (r.expiresOn && r.expiresOn < today) return { status: 'expired', offer: null, proposal: null };
  const p = c.proposal;
  const proposal = p && p.status === 'approved' && p.vehicle && p.monthly !== null && p.financed !== null && p.totalOfPayments !== null && p.tax !== null && p.fees !== null && p.apr !== null && p.term !== null
    ? { title: p.vehicle.title, stock: p.vehicle.stock, price: p.vehicle.price, discount: p.discount, down: p.down, tax: p.tax, fees: p.fees, apr: p.apr, term: p.term, payoff: p.payoff, equity: p.equity, financed: p.financed, monthly: p.monthly, totalOfPayments: p.totalOfPayments, note: p.note } : null;
  return { status: 'released', offer: { amount: r.amount, type: r.type, conditions: r.conditions, expiresOn: r.expiresOn, releasedAt: r.releasedAt }, proposal };
}
export const APPRAISAL_DISCLOSURE = 'This offer is for your vehicle as the dealership inspected it and is separate from any loan payoff, equity, payment illustration or financing. It is not a financing approval. No pressure. Take your time.';
export const PROPOSAL_DISCLOSURE = 'With approved credit. Reviewed by the dealership desk; APR and term are the figures shown, subject to lender approval, and not a guaranteed payment. Any loan payoff is confirmed with the lender.';

const draftSchema = z.object({ amount: z.number().finite().positive().max(10_000_000).nullable(), type: z.enum(['', 'purchase', 'trade', 'either']), conditions: z.string().max(300), expiresOn: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]) });
const pct = z.number().min(0).max(36).nullable(), months = z.number().int().min(1).max(96).nullable();
export const deskActionSchema = z.discriminatedUnion('do', [
  z.object({ do: z.literal('claim') }),
  z.object({ do: z.literal('save'), draft: draftSchema, notes: z.string().max(2000) }),
  z.object({ do: z.literal('photo'), path: z.string().max(300) }),
  z.object({ do: z.literal('release') }),
  z.object({ do: z.literal('work'), stock: z.string().trim().max(40), input: z.object({ discount: z.number().finite().nonnegative().max(10_000_000), down: z.number().finite().nonnegative().max(10_000_000), tax: nn, fees: nn, apr: pct, term: months, payoff: nn }) }),
  z.object({ do: z.literal('decide'), action: z.enum(['approve', 'no_fit', 'escalate']) }),
  z.object({ do: z.literal('rep'), repId: z.string().uuid().nullable() }),
]);
export type DeskAction = z.infer<typeof deskActionSchema>;
/** One reducer for every staff step (`ctx.vehicle` is the same-store available car the server resolved from the stock number), shared by the server and the test fixture so both enforce the same rules. */
export function applyDeskAction(c: AppraisalCase, a: Actor, x: DeskAction, ctx: { now: Date; storeStaff: string[]; vehicle: Proposal['vehicle'] }): AppraisalCase {
  const { now, storeStaff } = ctx;
  switch (x.do) {
    case 'claim': return claimCase(c, a);
    case 'save': return saveDraft(c, a, x.draft, x.notes);
    case 'photo': return addPhoto(c, a, x.path);
    case 'release': return releaseOffer(c, a, now);
    case 'work': if (x.stock && !ctx.vehicle) throw new Error('That stock number is not an available car at this dealership.'); return workProposal(c, a, { ...x.input, vehicle: x.stock ? ctx.vehicle : null });
    case 'decide': return decideProposal(c, a, x.action, now);
    case 'rep': return designateRep(c, a, x.repId, storeStaff);
  }
}
