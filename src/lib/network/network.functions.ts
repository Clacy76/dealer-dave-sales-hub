import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { MARKETPLACE_NETWORK_READY, NETWORK_EMPLOYER_ENROLLMENT_READY } from '@/lib/release-gates';
import { MAX_REQUEST_CARS, NETWORK_CODE, NETWORK_LISTING, NETWORK_TERMS_VERSION, VEHICLE_TOKEN, answerSchema, dealerSettingsSchema, enrollSchema, prefsSchema, readDealer, readAdmin, readInbox, readNames, readOrgs, readPublicCar, readPublicOrg, readRequests, readSend } from './network';
import { networkRpc, publicClient } from './network.server';

const READY = MARKETPLACE_NETWORK_READY as boolean;
/** Employer enrollment, its approval queue and link attribution; open on its own or with the whole network. */
const ENROLL = READY || NETWORK_EMPLOYER_ENROLLMENT_READY;
const uuid = z.string().uuid(), none = z.object({}).strict();
const noStore = () => setResponseHeader('Cache-Control', 'no-store');

/** Public: what a link code and a vehicle reference stand for. Only an approved organization and an authorized, currently listed vehicle answer. */
export const networkLanding = createServerFn({ method: 'POST' })
  .inputValidator(d => z.object({ ref: z.string().regex(NETWORK_CODE).nullable(), v: z.string().regex(VEHICLE_TOKEN).nullable(), listing: z.string().regex(NETWORK_LISTING).nullable() }).strict().parse(d))
  .handler(async ({ data }) => {
    if (!ENROLL) return { ready: false, enrollment: false, org: null, car: null };
    const sb = publicClient();
    const [org, car] = await Promise.all([
      data.ref ? networkRpc(sb, 'network_code_info', { _code: data.ref }, '').catch(() => null) : null,
      READY && (data.v || data.listing) ? networkRpc(sb, 'network_vehicle_ref', { _token: data.v, _listing: data.v ? null : data.listing }, '').catch(() => null) : null,
    ]);
    const found = readPublicOrg(org);
    return { ready: READY, enrollment: true, org: found && (READY || found.kind === 'employer') ? found : null, car: readPublicCar(car) };
  });

/** Verified shopper: remember which approved organization's link they arrived through. The link never grants anything. */
export const networkAttribute = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ ref: z.string().regex(NETWORK_CODE) }).strict().parse(d))
  .handler(async ({ data, context }) => { noStore(); if (!ENROLL) return { ok: false }; return { ok: (await networkRpc(context.supabase, 'network_attribute', { _code: data.ref }, 'This link could not be used.')) === true }; });

export const networkEnroll = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => enrollSchema.parse(d))
  .handler(async ({ data, context }) => {
    noStore();
    if (!READY && data.kind !== 'employer') throw new Error('Only employer enrollment is open.');
    await networkRpc(context.supabase, 'network_org_enroll', { _kind: data.kind, _name: data.name, _employees: data.kind === 'employer' ? data.employees : null, _contact_name: data.contactName || null, _contact_role: data.contactRole || null, _apply_url: data.kind === 'lender' ? data.applyUrl : null, _attest: data.attest, _terms: NETWORK_TERMS_VERSION }, 'Your enrollment could not be sent. Please try again.');
    return { ok: true };
  });
/** The signed-in contact's own organizations, with totals only. */
export const networkMyOrgs = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => none.parse(d))
  .handler(async ({ context }) => { noStore(); return ENROLL ? { ready: true, orgs: readOrgs(await networkRpc(context.supabase, 'network_org_mine', {}, 'Your organizations could not be loaded.')) } : { ready: false, orgs: [] }; });

/** Platform administrator with two-step verification (checked in the database): company totals and the approval queue. */
export const networkQueue = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => none.parse(d))
  .handler(async ({ context }) => { noStore(); return ENROLL ? { ready: true, ...readAdmin(await networkRpc(context.supabase, 'network_org_queue', {}, 'The queue could not be loaded.')) } : { ready: false, ...readAdmin(null) }; });
export const networkReview = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ id: uuid, decision: z.enum(['approve', 'reject', 'revoke']) }).strict().parse(d))
  .handler(async ({ data, context }) => { noStore(); return { status: String(await networkRpc(context.supabase, 'network_org_review', { _id: data.id, _decision: data.decision }, 'That decision could not be saved.')) }; });

/** One store's own participation, limit and inbox; the database admits its managers only. */
export const networkDealer = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ dealershipId: uuid }).strict().parse(d))
  .handler(async ({ data, context }) => {
    noStore();
    if (!READY) return { ready: false, dealer: null, inbox: [] };
    const [dealer, inbox] = await Promise.all([networkRpc(context.supabase, 'network_dealer_get', { _d: data.dealershipId }, 'Marketplace settings could not be loaded.'), networkRpc(context.supabase, 'network_inbox', { _d: data.dealershipId }, 'Requests could not be loaded.')]);
    return { ready: true, dealer: readDealer(dealer), inbox: readInbox(inbox) };
  });
export const networkDealerSave = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ dealershipId: uuid, settings: dealerSettingsSchema }).strict().parse(d))
  .handler(async ({ data, context }) => {
    noStore(); const s = data.settings;
    return { status: String(await networkRpc(context.supabase, 'network_dealer_save', { _d: data.dealershipId, _s: { participate: s.participate, consent: s.consent, accepts_requests: s.acceptsRequests, outside_financing: s.outsideFinancing, methods: s.methods, cu_friendly: s.cuFriendly, alt_financing: s.altFinancing } }, 'Your marketplace settings could not be saved.')) };
  });
export const networkRespond = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.union([z.object({ id: uuid, action: z.literal('pass') }).strict(), z.object({ id: uuid, action: z.enum(['offer', 'counter']), answer: answerSchema }).strict()]).parse(d))
  .handler(async ({ data, context }) => {
    noStore();
    const a = data.action === 'pass' ? {} : { price: data.answer.price, fees: data.answer.fees, tax: data.answer.tax, protection: data.answer.protection, protection_price: data.answer.protectionPrice, down: data.answer.down, trade_allowance: data.answer.tradeAllowance,
      funding: data.answer.funding, term: data.answer.term, apr: data.answer.apr, conditions: data.answer.conditions, expires_on: data.answer.expiresOn, stock: data.action === 'counter' ? data.answer.stock : '' };
    await networkRpc(context.supabase, 'network_respond', { _rd: data.id, _action: data.action, _t: a }, 'Your answer could not be saved. Please try again.');
    return { ok: true };
  });

/** Verified shopper: their own requests and offers. */
export const networkRequests = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => none.parse(d))
  .handler(async ({ context }) => { noStore(); return READY ? { ready: true, requests: readRequests(await networkRpc(context.supabase, 'network_my_requests', {}, 'Your requests could not be loaded.')) } : { ready: false, requests: [] }; });
/** Shown only when the shopper asks for it. */
export const networkAltDealers = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => none.parse(d))
  .handler(async ({ context }) => { noStore(); return { dealers: readNames(await networkRpc(context.supabase, 'network_alt_dealers', {}, 'The list could not be loaded.')) }; });
/** The shopper's confirmed request for cars in their own garage. Carries no name, email, phone or credit information; the same key never sends twice. */
export const networkSend = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ key: z.string().regex(/^[a-z0-9-]{8,64}$/), tokens: z.array(z.string().regex(VEHICLE_TOKEN)).min(1).max(MAX_REQUEST_CARS), prefs: prefsSchema, confirm: z.literal(true) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    noStore(); const p = data.prefs;
    const r = readSend(await networkRpc(context.supabase, 'network_request_send', { _idem: data.key, _tokens: data.tokens, _confirm: data.confirm, _prefs: { financing: p.financing, timing: p.timing, term: p.term, down: p.down, budget_payment: p.budgetPayment, trade: p.trade, alt_ok: p.altOk } }, 'Your request could not be sent. Please try again.'));
    if (!r) throw new Error('Your request could not be sent. Please try again.');
    return r;
  });
export const networkSelect = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ offer: uuid, share: z.literal(true) }).strict().parse(d))
  .handler(async ({ data, context }) => { noStore(); await networkRpc(context.supabase, 'network_select', { _offer: data.offer, _share: data.share }, 'That offer could not be chosen. Please try again.'); return { ok: true }; });
export const networkWithdraw = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ request: uuid }).strict().parse(d))
  .handler(async ({ data, context }) => { noStore(); return { ok: (await networkRpc(context.supabase, 'network_withdraw', { _request: data.request }, 'Your request could not be withdrawn.')) === true }; });
