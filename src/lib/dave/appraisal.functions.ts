import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { CUSTOMER_QR_SUBMISSION_ENABLED, SERVICE_APPRAISAL_STORAGE_READY, requireReleaseGate } from '@/lib/release-gates';
import { applyDeskAction, comfortSchema, deskActionSchema, type AppraisalCase } from './appraisal';
import { appraisalBackend, appraisalStatus, caseFromRow, caseState, caseTable, requestAppraisal } from './appraisal.server';

const access = { guest: z.string().regex(/^[a-f0-9]{32}$/).optional(), secret: z.string().regex(/^[a-f0-9]{64}$/) };
const amount = z.number().finite().nonnegative().max(10_000_000).nullable();
const request = z.object({
  intent: z.enum(['sell', 'trade', 'both']), year: z.number().int().min(1900).max(2100).nullable(), make: z.string().trim().max(40), model: z.string().trim().max(40),
  vin: z.union([z.literal(''), z.string().regex(/^[A-HJ-NPR-Z0-9]{17}$/)]), miles: z.number().int().nonnegative().max(2_000_000).nullable(), condition: z.enum(['', 'excellent', 'good', 'fair', 'needs_work']),
  roRef: z.string().trim().max(30), location: z.string().trim().max(60),
  budget: z.object({ payment: amount, payoff: amount, remainingTerm: z.number().int().nonnegative().max(120).nullable(), comfort: comfortSchema }).nullable(), introOptIn: z.boolean(),
});

/** Consented appraisal request from a service sign, through the existing atomic sign submission. */
export const appraisalAsk = createServerFn({ method: 'POST' }).inputValidator(d => z.object({ ...access, request, contact: z.object({ name: z.string().trim().min(1).max(80), email: z.union([z.literal(''), z.string().email().max(200)]), phone: z.string().max(40) }), consent: z.literal(true) }).parse(d)).handler(async ({ data }) => {
  await (await import('@/lib/consumer/qr-entry.server')).requireSignAccess(data.secret, data.guest);
  requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, 'Customer submission');
  return requestAppraisal(appraisalBackend(data.secret), data);
});
/** The released offer for this chat only, or nothing. Saves nothing. */
export const appraisalCheck = createServerFn({ method: 'POST' }).inputValidator(d => z.object(access).parse(d)).handler(async ({ data }) => {
  await (await import('@/lib/consumer/qr-entry.server')).requireSignAccess(data.secret, data.guest);
  return appraisalStatus(appraisalBackend(data.secret));
});

const COLS = 'id,dealership_id,chat_id,conversation_id,assigned_to,version,state';
/** Desk cases for the conversations a manager can already see (row-level access decides). Empty while desk storage is off. */
export const appraisalDeskCases = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => z.object({ dealershipId: z.string().uuid(), conversationIds: z.array(z.string().uuid()).max(50) }).parse(d)).handler(async ({ data, context }): Promise<{ ready: boolean; cases: { conversationId: string; case: AppraisalCase }[] }> => {
  if (!SERVICE_APPRAISAL_STORAGE_READY || !data.conversationIds.length) return { ready: SERVICE_APPRAISAL_STORAGE_READY, cases: [] };
  const r = await caseTable(context.supabase).select(COLS).eq('dealership_id', data.dealershipId).in('conversation_id', data.conversationIds);
  return { ready: true, cases: (r.data ?? []).flatMap(x => (x.conversation_id ? [{ conversationId: x.conversation_id, case: caseFromRow(x) }] : [])) };
});
/** One staff step on one case, as the signed-in manager. Rules live in applyDeskAction; the database re-checks store and role. */
export const appraisalDeskAct = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(d => z.object({ id: z.string().uuid(), action: deskActionSchema }).parse(d)).handler(async ({ data, context }): Promise<AppraisalCase> => {
  requireReleaseGate(SERVICE_APPRAISAL_STORAGE_READY, 'Service appraisal desk');
  const sb = context.supabase, t = caseTable(sb);
  const row = (await t.select(COLS).eq('id', data.id).maybeSingle()).data;
  if (!row) throw new Error('This appraisal is not available to you.');
  const [mgr, team] = await Promise.all([sb.rpc('is_dealer_manager', { _u: context.userId, _d: row.dealership_id }), sb.from('memberships').select('user_id').eq('dealership_id', row.dealership_id).eq('active', true).eq('platform_granted', false)]);
  const a = data.action;
  const car = a.do === 'work' && a.stock ? (await sb.from('vehicles').select('public_token,year,make,model,trim_level,stock_number,price').eq('dealership_id', row.dealership_id).eq('stock_number', a.stock).eq('status', 'available').is('missing_since', null).limit(1).maybeSingle()).data : null;
  const vehicle = car && car.price !== null ? { token: car.public_token, title: [car.year, car.make, car.model, car.trim_level].filter(Boolean).join(' ').slice(0, 80), stock: car.stock_number, price: car.price } : null;
  const next = applyDeskAction(caseFromRow(row), { id: context.userId, dealerId: row.dealership_id, manager: mgr.data === true }, a, { now: new Date(), storeStaff: (team.data ?? []).map(m => m.user_id), vehicle });
  const saved = await t.update({ state: caseState(next), version: row.version + 1 }).eq('id', row.id).eq('version', row.version).select(COLS);
  if (saved.error || !saved.data?.[0]) throw new Error('Someone else just changed this appraisal. Reload and try again.');
  return caseFromRow(saved.data[0]);
});
