import { publicRateOptions, DEFAULT_ESCALATION, type DaveLimits } from '@/lib/deals/negotiation';
import type { Program } from '@/lib/deals/programs';
import { getRequestHeader } from '@tanstack/react-start/server';
import { storeBodyCounts } from './shopping';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { filterShoppingInventory, type ShoppingEntry, type ShoppingFilters, type ShoppingVehicle, type ScopedVehicle } from './shopping';
import { agingThreshold, stockAge } from './aging';
import { parseOptions } from '@/lib/qr/vehicle-public';

function publicClient(bearer?: string) {
  const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error('Dave is unavailable');
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith('sb_') && h.get('Authorization') === `Bearer ${key}`) h.delete('Authorization'); h.set('apikey', key); if(bearer?.startsWith('Bearer '))h.set('Authorization',bearer); return fetch(input, { ...init, headers: h }); } } });
}
async function hash(secret: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))), b => b.toString(16).padStart(2, '0')).join('');
}

/** Public entry authorization must succeed before any privileged inventory query. */
export async function authorizeShopping(entry: ShoppingEntry) {
  const sb = publicClient(entry.kind === 'vehicle' ? undefined : getRequestHeader('Authorization'));
  if (entry.kind === 'vehicle') {
    const r = await sb.rpc('vehicle_chat_get', { _secret: entry.access });
    if (r.error || !r.data) throw new Error('Chat expired. Please scan again');
    const chat = r.data as unknown as { token: string; dealer: string; transcript: { role: string; body: string }[]; turns: number };
    const { supabaseAdmin: a } = await import('@/integrations/supabase/client.server');
    const v = await a.from('vehicles').select('dealership_id,id').eq('public_token', chat.token).eq('status', 'available').is('missing_since', null).maybeSingle();
    if (!v.data) throw new Error('This vehicle is no longer available');
    return { dealerId: v.data.dealership_id, dealer: chat.dealer, originalToken: chat.token, transcript: chat.transcript, salesperson: null, maxAge: 48, test: false, signChatId: null };
  }
  if (entry.kind === 'sign') {
    // This existing public RPC validates expiry/revocation, sign enablement and dealer inventory scope.
    const r = await sb.rpc('dave_qr_inventory', { _secret: entry.access, _criteria: {}, _page: 0 });
    if (r.error || !r.data) throw new Error('Dave is not enabled for this sign');
    const { supabaseAdmin: a } = await import('@/integrations/supabase/client.server');
    const c = await a.from('dave_qr_chats').select('id,dealership_id,transcript,test').eq('secret_hash', await hash(entry.access)).gt('expires_at', new Date().toISOString()).is('revoked_at', null).maybeSingle();
    if (!c.data) throw new Error('Chat expired');
    const d = await a.from('dealerships').select('name').eq('id', c.data.dealership_id).maybeSingle();
    const inv = r.data as unknown as { freshnessHours: number; test: boolean };
    return { dealerId: c.data.dealership_id, dealer: d.data?.name ?? '', originalToken: null, transcript: c.data.transcript as unknown as { role: string; body: string }[], salesperson: null, maxAge: inv.freshnessHours, test: inv.test, signChatId: c.data.id };
  }
  const { requireVerifiedShopper } = await import('@/lib/consumer/qr-entry.server');
  await requireVerifiedShopper(sb);
  const verified = await sb.rpc('business_card_shopper_access', { _token: entry.access });
  if (verified.error || verified.data !== true) throw new Error('Complete verified customer sign-up before chatting');
  const r = await sb.rpc('public_card', { _token: entry.access });
  if (r.error || !Array.isArray(r.data) || !r.data.length) throw new Error('This card is unavailable');
  const { supabaseAdmin: a } = await import('@/integrations/supabase/client.server');
  const c = await a.from('business_cards').select('dealership_id,user_id,display_name').eq('token', entry.access).eq('active', true).maybeSingle();
  if (!c.data) throw new Error('This card is unavailable');
  const member = await a.from('memberships').select('id').eq('dealership_id', c.data.dealership_id).eq('user_id', c.data.user_id).eq('active', true).limit(1);
  if (!member.data?.length) throw new Error('This salesperson is unavailable');
  const d = await a.from('dealerships').select('name').eq('id', c.data.dealership_id).maybeSingle();
  return { dealerId: c.data.dealership_id, dealer: d.data?.name ?? '', originalToken: null, transcript: [], salesperson: c.data.display_name, maxAge: 48, test: false, signChatId: null };
}

export async function shoppingInventory(entry: ShoppingEntry, filters: ShoppingFilters, selected?: string | null) {
  return storeInventory(await authorizeShopping(entry), filters, selected);
}
/** Same life as the public vehicle page and My Garage links for these approved pictures; screens renew a failed one (photo-renewal.ts). */
const PHOTO_LINK_SECONDS = 3600;
export type ShoppingScope = { dealerId: string; dealer: string; originalToken: string | null; transcript: { role: string; body: string }[]; salesperson: string | null; maxAge: number; test: boolean; signChatId: string | null };
/** One store's customer-visible inventory (available, shown to customers, not missing). The caller supplies an already-authorized scope; `offset` pages the matches. */
export async function storeInventory(ctx: ShoppingScope, filters: ShoppingFilters, selected?: string | null, offset = 0) {
  const { supabaseAdmin: a } = await import('@/integrations/supabase/client.server');
  const config = await a.from('dave_agent_versions').select('config').eq('dealership_id', ctx.dealerId).eq('state', 'published').maybeSingle();
  const threshold = agingThreshold(config.data?.config);
  const dealer = await a.from('dealerships').select('timezone').eq('id', ctx.dealerId).maybeSingle();
  const cols = 'id,dealership_id,public_token,year,make,model,trim_level,vin,stock_number,price,mileage,body_style,last_seen_at,status,missing_since,public_visible,inventory_received_at,exterior_color,listed_options,drivetrain';
  const query = a.from('vehicles').select(cols).eq('dealership_id', ctx.dealerId).eq('status', 'available').is('missing_since', null).eq('public_visible', true);
  // Paginate rather than claiming the first database page is the whole dealership.
  const rows: ScopedVehicle[] = [];
  let complete = true;
  for (let page = 0; page < 10; page++) {
    const r = await query.order('id').range(page * 500, page * 500 + 499);
    if (r.error) throw new Error('Inventory could not be refreshed');
    const batch = r.data ?? [];
    const ids = batch.map(v => v.id);
    const specs = ids.length ? await a.from('vehicle_spec_sheets').select('vehicle_id,vin,specs').in('vehicle_id', ids) : { data: [] };
    const seatMap = new Map((specs.data ?? []).map(s => [s.vehicle_id, s]));
    for (const v of batch) {
      const s = seatMap.get(v.id);
      const verified = s?.specs as { verified?: Record<string, unknown> } | undefined;
      const count = s?.vin === v.vin ? Number(verified?.verified?.['seats']) : NaN;
      rows.push({ dealerId: v.dealership_id, token: v.public_token, title: [v.year,v.make,v.model,v.trim_level].filter(Boolean).join(' '), vin: v.vin, stock: v.stock_number, price: v.price, mileage: v.mileage, seats: Number.isInteger(count) && count > 0 ? count : null, body: v.body_style, photo: null, lastSeen: v.last_seen_at, status: v.status, missing: v.missing_since, publicVisible: v.public_visible, daysInStock: stockAge(v.inventory_received_at), color: v.exterior_color, features: [...parseOptions(v.listed_options), ...(v.drivetrain ? [v.drivetrain] : [])], towingVerified: false });
    }
    if (batch.length < 500) break;
    if (page === 9) complete = false;
  }
  // Saved available records are useful, but are never claimed to be a live feed.
  const match = filterShoppingInventory(rows, ctx.dealerId, filters, threshold);
  // Other colors are possibilities only until shopper explicitly relaxes that preference.
  const colorAlternatives = filters.color && !filters.colorFlexible && !match.length ? filterShoppingInventory(rows, ctx.dealerId, { ...filters, colorFlexible: true }, threshold).slice(0, 12) : [];
  const preferences = { colorUnavailable: !!filters.color && !match.length, hasColorAlternatives: colorAlternatives.length > 0, colorAlternatives: colorAlternatives.map(v => ({ token: v.token, title: v.title, color: v.color })), savingsVerified: false };
  const choices = match.slice(offset, offset + 12);
  const storeCounts = storeBodyCounts(rows, ctx.dealerId);
  const activeToken = selected ?? ctx.originalToken;
  let active: ShoppingVehicle | null = activeToken ? rows.find(v => v.token === activeToken) ?? null : null;
  if (activeToken && !active) {
    if (activeToken !== ctx.originalToken) throw new Error('Choose an available vehicle from this dealership');
    // Original vehicle QR can disclose facts, but not private prices/photos.
    const { qrVehicleFacts } = await import('@/lib/qr/vehicle-facts.server');
    const f = await qrVehicleFacts(activeToken);
    if (f) active = { token: activeToken, title: [f.title,f.trim].filter(Boolean).join(' '), vin: f.vin, stock: f.stock, price: f.price, mileage: f.mileage, body: null, seats: null, photo: null, lastSeen: null };
  }
  const tokens = [...new Set([...choices.map(v => v.token), ...(active ? [active.token] : [])])];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if(!token) continue;
    const v = await a.from('vehicles').select('id').eq('public_token', token).eq('dealership_id', ctx.dealerId).eq('public_visible', true).maybeSingle();
    if (!v.data) continue;
    const p = await a.from('vehicle_photos').select('storage_path').eq('dealership_id', ctx.dealerId).eq('vehicle_id', v.data.id).eq('approved', true).order('position').limit(1).maybeSingle();
    if (!p.data?.storage_path || !p.data.storage_path.startsWith(`${ctx.dealerId}/${v.data.id}/`)) continue;
    const signed = await a.storage.from('vehicle-photos').createSignedUrl(p.data.storage_path, PHOTO_LINK_SECONDS);
    const choice = choices.find(v => v.token === token);
    if (choice) choice.photo = signed.data?.signedUrl ?? null;
    if (active && active.token === token) active.photo = signed.data?.signedUrl ?? null;
  }
  const feed = await a.from('feed_sources').select('last_success_at').eq('dealership_id', ctx.dealerId).eq('status', 'active').order('last_success_at', { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  const success = feed.data?.last_success_at ?? null;
  const freshFeed = success !== null && Date.parse(success) > Date.now() - ctx.maxAge * 3600000;
  const freshRows = choices.every(v => v.lastSeen !== null && Date.parse(v.lastSeen) > Date.now() - ctx.maxAge * 3600000);
  const programRows = await a.from('dealer_programs').select('*').eq('dealership_id', ctx.dealerId).eq('kind', 'special_rate').eq('active', true);
  const rates = publicRateOptions((programRows.data ?? []) as unknown as Program[], new Date());
  return { ctx, rates, vehicles: choices.map(({ dealerId: _d, status: _s, missing: _m, publicVisible: _p, ...v }) => v), active, total: match.length, complete, liveVerified: !ctx.test && freshFeed && freshRows, feedSuccess: success, preferences, storeCounts, agingThresholdDays: threshold, timezone: dealer.data?.timezone ?? 'dealership local time' };
}
/** Per-dealership hourly budget for anonymous paid AI calls; call immediately before any paid model request. */
export async function admitPublicAi(entry: ShoppingEntry, kind: 'text' | 'voice' | 'live'): Promise<void> {
  const ctx = await authorizeShopping(entry);
  const { DAVE_COST_ESTIMATE, hourlyKind } = await import('./ai-budget');
  const meter = kind === 'voice' ? 'tts' : kind;
  const { supabaseAdmin: a } = await import('@/integrations/supabase/client.server');
  const rpc = (a as unknown as { rpc: (n: string, x: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> }).rpc.bind(a);
  const r = await rpc('public_ai_admit', { _dealership: ctx.dealerId, _kind: hourlyKind(meter) });
  if (r.error || r.data !== true) throw new Error('Dave is busy right now. Too many requests; please try again shortly or tap Talk to the team.');
  // Per-dealer monthly budget: at the cap paid AI stops and Dave falls back (free voice / leave details).
  const b = await rpc('dave_budget_admit', { _dealership: ctx.dealerId, _kind: meter, _est: DAVE_COST_ESTIMATE[meter] });
  if (b.error || b.data === 'capped') throw new Error('Dave is busy right now. Please leave your details or tap Talk to the team.');
}

/** Dealer-set price authority for D.A.V.E.; absent row means no discount authority (every number escalates). */
export async function daveLimits(dealerId: string): Promise<DaveLimits> {
  const { supabaseAdmin: a } = await import('@/integrations/supabase/client.server');
  const r = await a.from('dealer_dave_limits').select('max_discount_pct,escalation_roles').eq('dealership_id', dealerId).maybeSingle();
  return { maxDiscountPct: Number(r.data?.max_discount_pct ?? 0), escalationRoles: r.data?.escalation_roles ?? DEFAULT_ESCALATION };
}
