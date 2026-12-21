import { createClient } from '@supabase/supabase-js';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { Database, Json } from '@/integrations/supabase/types';
import type { Program } from '@/lib/deals/programs';
import { publicRateOptions, type PublicRateOption } from '@/lib/deals/negotiation';
import { parseOptions } from '@/lib/qr/vehicle-public';
import { SERVICE_OFFERS_STORAGE_READY } from '../release-gates';
import { authorizeShopping } from './shopping.server';
import { parseVpic } from './vehicle-specs';
import { decideServiceOffers, keepVsUpgrade, tradeUpInterest, tradeUpSummary, type CurrentVehicle, type OfferDecision, type OfferVehicle, type ServiceOffer, type UpgradeInputs } from './trade-up';

export type TradeUpVehicle = { id: string; token: string; title: string; stock: string | null; vin: string | null; price: number | null; mileage: number | null; condition: string | null; facts: Record<string, string> | null; listed: string[]; offer: OfferVehicle };
export type TradeUpContact = { name: string; email: string; phone: string };
export type TradeUpBackend = {
  /** Throws unless this chat came from an active, approved service sign at a store with service trade-up switched on. */
  scope(): Promise<{ dealerId: string; submitted: boolean; chatId?: string }>;
  /** The selected car from this store's customer-visible available inventory, or null. */
  vehicle(dealerId: string, token: string): Promise<TradeUpVehicle | null>;
  offers(dealerId: string): Promise<ServiceOffer[]>;
  /** The existing atomic consented submission; true only when the store's queue confirmed it. */
  submit(input: Record<string, Json>): Promise<boolean>;
};
export const NOT_SENT = 'Nothing was sent.';

/** Shared by the comparison and the manager request, so both use one server-side offer decision for the same car. */
export async function tradeUpOffers(b: TradeUpBackend, dealerId: string, v: TradeUpVehicle, today: string): Promise<{ offers: OfferDecision[]; rebate: number }> {
  return decideServiceOffers(await b.offers(dealerId), v.offer, today);
}
/**
 * "Have a manager confirm these numbers": recomputed here from the shopper's inputs, never taken from the browser's
 * totals. Requires affirmative consent, a selected eligible car and a store manager; a repeat never sends twice.
 */
export async function confirmTradeUp(b: TradeUpBackend, input: { selected: string | null; current: CurrentVehicle; inputs: UpgradeInputs; contact: TradeUpContact; consent: boolean }, now = new Date()): Promise<{ queued: true; duplicate: boolean }> {
  if (input.consent !== true) throw new Error(`Tick the box to share this summary with a manager. ${NOT_SENT}`);
  if (!input.contact.name.trim() || (!input.contact.email.trim() && !input.contact.phone.trim())) throw new Error(`Add your name and an email or phone so a manager can reply. ${NOT_SENT}`);
  const scope = await b.scope();
  if (scope.submitted) return { queued: true, duplicate: true };
  if (!input.selected) throw new Error(`Choose a car from this dealership first. ${NOT_SENT}`);
  const v = await b.vehicle(scope.dealerId, input.selected);
  if (!v) throw new Error(`That car is no longer available here. Choose another one. ${NOT_SENT}`);
  const decided = await tradeUpOffers(b, scope.dealerId, v, now.toISOString().slice(0, 10));
  const result = keepVsUpgrade(input.current, v.price, input.inputs, decided.rebate);
  if (result.error) throw new Error(`${result.error}. ${NOT_SENT}`);
  const summary = tradeUpSummary(v, input.current, input.inputs, result, decided.offers, now.toISOString());
  let ok = false;
  try {
    ok = await b.submit({ name: input.contact.name.trim(), email: input.contact.email.trim(), phone: input.contact.phone.trim(), consent: true, tradeConsent: true, trade: { year: input.current.year, make: input.current.make, model: input.current.model, mileage: input.current.miles }, vehicleId: v.id, interest: tradeUpInterest(summary), appointmentKind: 'none', requestedTime: '', entry: 'qr', tradeUp: summary as unknown as Json });
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    if (/No authorized team/i.test(m)) throw new Error(`No manager is set up to review this yet. ${NOT_SENT} Please ask the service desk.`);
    if (/no longer eligible/i.test(m)) throw new Error(`That car is no longer available here. Choose another one. ${NOT_SENT}`);
    throw new Error(`We could not reach the dealership team. ${NOT_SENT} You can try again.`);
  }
  if (!ok) throw new Error(`The dealership did not confirm the request. ${NOT_SENT} You can try again.`);
  return { queued: true, duplicate: false };
}

function publicClient() {
  const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error('Dave is unavailable');
  const bearer = getRequestHeader('Authorization');
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith('sb_') && h.get('Authorization') === `Bearer ${key}`) h.delete('Authorization'); h.set('apikey', key); if (bearer?.startsWith('Bearer ')) h.set('Authorization', bearer); return fetch(input, { ...init, headers: h }); } } });
}
type OfferRow = { id: string; dealership_id: string; service_category: string | null; title: string; details: string; disclaimer: string; amount: number | null; eligibility: unknown; stacking: string | null; approved: boolean; approved_at: string | null; starts_on: string | null; ends_on: string | null };
const CATEGORIES = new Set(['service', 'used_acquisition', 'cpo_candidate', 'upgrade_rebate']);
export function offerFromRow(r: OfferRow): ServiceOffer | null {
  if (!r.service_category || !CATEGORIES.has(r.service_category)) return null;
  const e = r.eligibility && typeof r.eligibility === 'object' && !Array.isArray(r.eligibility) ? r.eligibility as { vins?: unknown; rule?: unknown } : null;
  const vins = Array.isArray(e?.vins) ? e.vins.filter((x): x is string => typeof x === 'string') : [];
  const rule = e?.rule && typeof e.rule === 'object' && !Array.isArray(e.rule) ? e.rule as NonNullable<ServiceOffer['eligibility']>['rule'] : null;
  return { id: r.id, dealershipId: r.dealership_id, category: r.service_category as ServiceOffer['category'], title: r.title, terms: r.details, disclaimer: r.disclaimer, amount: r.amount, eligibility: e ? { vins, rule } : null, stacking: r.stacking === 'stackable' ? 'stackable' : 'none', approved: r.approved, approvedAt: r.approved_at, startsOn: r.starts_on, endsOn: r.ends_on };
}
/** Bounded NHTSA decode of a shopper-typed VIN for the comparison only; nothing is stored. */
export async function decodeShopperVin(vin: string): Promise<{ title: string; facts: Record<string, string> } | null> {
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return null;
  try {
    const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${vin}?format=json`, { signal: AbortSignal.timeout(6000), redirect: 'manual' });
    if (!r.ok) return null;
    const text = await r.text(); if (text.length > 300_000) return null;
    const row = (JSON.parse(text) as { Results?: Record<string, unknown>[] }).Results?.[0];
    if (!row || String(row['ErrorCode'] ?? '').split(',')[0]?.trim() !== '0') return null;
    return { title: [row['ModelYear'], row['Make'], row['Model']].map(x => String(x ?? '').trim()).filter(Boolean).join(' '), facts: parseVpic(row).verified };
  } catch { return null; }
}
/** Real backend for one verified sign chat. Reads are scoped to the chat's own dealership after the public sign check passes. */
export function tradeUpBackend(secret: string): TradeUpBackend {
  const entry = { kind: 'sign' as const, access: secret };
  const admin = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin;
  return {
    async scope() {
      const ctx = await authorizeShopping(entry);
      const a = await admin();
      const chat = ctx.signChatId ? await a.from('dave_qr_chats').select('sign_id,conversation_id').eq('id', ctx.signChatId).eq('dealership_id', ctx.dealerId).maybeSingle() : null;
      const [settings, sign] = await Promise.all([
        a.from('dave_qr_settings').select('service_trade_enabled').eq('dealership_id', ctx.dealerId).maybeSingle(),
        chat?.data ? a.from('signage_signs').select('journey,active').eq('id', chat.data.sign_id).eq('dealership_id', ctx.dealerId).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (!chat?.data || !settings.data?.service_trade_enabled || sign.data?.journey !== 'service' || !sign.data.active) throw new Error('Service trade-up is not available on this sign.');
      return { dealerId: ctx.dealerId, submitted: !!chat.data.conversation_id, ...(ctx.signChatId ? { chatId: ctx.signChatId } : {}) };
    },
    async vehicle(dealerId, token) {
      const a = await admin();
      const r = await a.from('vehicles').select('id,dealership_id,public_token,year,make,model,trim_level,vin,stock_number,price,mileage,condition,listed_options,drivetrain').eq('public_token', token).eq('dealership_id', dealerId).eq('status', 'available').is('missing_since', null).eq('public_visible', true).maybeSingle();
      const v = r.data; if (!v) return null;
      const sheet = v.vin ? await a.from('vehicle_spec_sheets').select('vin,specs').eq('vehicle_id', v.id).maybeSingle() : null;
      const verified = sheet?.data && sheet.data.vin === v.vin?.toUpperCase() ? (sheet.data.specs as { verified?: Record<string, string> } | null)?.verified ?? null : null;
      return { id: v.id, token: v.public_token, title: [v.year, v.make, v.model, v.trim_level].filter(Boolean).join(' '), stock: v.stock_number, vin: v.vin, price: v.price, mileage: v.mileage, condition: v.condition, facts: verified, listed: [...parseOptions(v.listed_options), ...(v.drivetrain ? [v.drivetrain] : [])].slice(0, 24), offer: { dealershipId: v.dealership_id, vin: v.vin, condition: v.condition, year: v.year, make: v.make, model: v.model } };
    },
    async offers(dealerId) {
      if (!SERVICE_OFFERS_STORAGE_READY) return [];
      const a = await admin();
      const r = await (a.from('marketing_promotions') as unknown as { select: (c: string) => { eq: (k: string, v: unknown) => { eq: (k: string, v: unknown) => { not: (k: string, o: string, v: null) => { limit: (n: number) => PromiseLike<{ data: OfferRow[] | null; error: unknown }> } } } } })
        .select('id,dealership_id,service_category,title,details,disclaimer,amount,eligibility,stacking,approved,approved_at,starts_on,ends_on').eq('dealership_id', dealerId).eq('approved', true).not('service_category', 'is', null).limit(100);
      if (r.error) return [];
      return (r.data ?? []).flatMap(x => offerFromRow(x) ?? []);
    },
    async submit(input) {
      const r = await publicClient().rpc('dave_qr_submit', { _secret: secret, _input: input });
      if (r.error) throw new Error(r.error.message);
      return typeof r.data === 'object' && r.data !== null && !Array.isArray(r.data) && r.data['queued'] === true;
    },
  };
}
export async function tradeUpRates(dealerId: string): Promise<PublicRateOption[]> {
  const a = (await import('@/integrations/supabase/client.server')).supabaseAdmin;
  const rows = await a.from('dealer_programs').select('*').eq('dealership_id', dealerId).eq('kind', 'special_rate').eq('active', true);
  return publicRateOptions((rows.data ?? []) as unknown as Program[], new Date());
}
