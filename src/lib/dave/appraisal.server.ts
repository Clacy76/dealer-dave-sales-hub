import type { Json } from '@/integrations/supabase/types';
import { SERVICE_APPRAISAL_STORAGE_READY } from '../release-gates';
import { appraisalInterest, appraisalRecipient, appraisalRequest, customerView, newCase, type AppraisalCase, type AppraisalInput, type AppraisalRequest, type CustomerView, type DeskStaff } from './appraisal';
import { NOT_SENT, tradeUpBackend, type TradeUpContact } from './trade-up.server';

export type AppraisalBackend = {
  /** Throws unless this chat came from an active, approved service sign at a store with service trade-up switched on. */
  scope(): Promise<{ dealerId: string; chatId: string; submitted: boolean }>;
  /** The existing atomic consented submission (one conversation per chat); true only when the store's queue confirmed it. */
  submit(input: Record<string, Json>): Promise<boolean>;
  /** Opens the one desk case for this chat (idempotent). A no-op while desk storage is off. */
  open(dealerId: string, chatId: string, request: AppraisalRequest): Promise<void>;
  find(dealerId: string, chatId: string): Promise<AppraisalCase | null>;
  /** True when desk storage is on, so a released offer can be shown in this chat. */
  inChat: boolean;
};
/**
 * "Get an offer while I wait": one consented, retry-safe request to the same store's desk. No replacement car,
 * budget or finance detail is required. A repeat (or a chat that already asked a manager) never creates a second task.
 */
export async function requestAppraisal(b: AppraisalBackend, input: { request: AppraisalInput; contact: TradeUpContact; consent: boolean }, now = new Date()): Promise<{ queued: true; duplicate: boolean; inChat: boolean }> {
  if (input.consent !== true) throw new Error(`Tick the box to ask for an appraisal offer. ${NOT_SENT}`);
  if (!input.contact.name.trim() || (!input.contact.email.trim() && !input.contact.phone.trim())) throw new Error(`Add your name and an email or phone so the team can find you. ${NOT_SENT}`);
  const r = input.request;
  if (!r.make.trim() && !r.model.trim() && !r.vin && !r.roRef.trim()) throw new Error(`Tell us which vehicle: make and model, VIN, or your repair order number. ${NOT_SENT}`);
  const scope = await b.scope();
  const request = appraisalRequest(r, now.toISOString());
  if (!scope.submitted) {
    let ok = false;
    try {
      ok = await b.submit({ name: input.contact.name.trim(), email: input.contact.email.trim(), phone: input.contact.phone.trim(), consent: true, tradeConsent: true, trade: { year: r.year, make: r.make, model: r.model, mileage: r.miles }, vehicleId: null, interest: appraisalInterest(request), appointmentKind: 'none', requestedTime: '', entry: 'qr', appraisal: request as unknown as Json });
    } catch (e) {
      if (/No authorized team/i.test(e instanceof Error ? e.message : '')) throw new Error(`No manager is set up to appraise vehicles here yet. ${NOT_SENT} Please ask the service desk.`);
      throw new Error(`We could not reach the dealership team. ${NOT_SENT} You can try again.`);
    }
    if (!ok) throw new Error(`The dealership did not confirm the request. ${NOT_SENT} You can try again.`);
  }
  await b.open(scope.dealerId, scope.chatId, request).catch(() => undefined);
  return { queued: true, duplicate: scope.submitted, inChat: b.inChat };
}
/** What this chat may see right now. Decided on the server so drafts, notes and photos never reach the browser. */
export async function appraisalStatus(b: AppraisalBackend, now = new Date()): Promise<{ inChat: boolean; view: CustomerView | null }> {
  if (!b.inChat) return { inChat: false, view: null };
  const scope = await b.scope();
  return { inChat: true, view: customerView(await b.find(scope.dealerId, scope.chatId), scope.chatId, scope.dealerId, now.toISOString().slice(0, 10)) };
}

/** Storage proposed in docs/remediation/14-service-appraisals.sql; not in the generated types until it is applied. */
export type CaseRow = { id: string; dealership_id: string; chat_id: string; conversation_id: string | null; assigned_to: string | null; version: number; state: unknown };
type Res<T> = PromiseLike<{ data: T; error: { message: string } | null }>;
type Filter = { eq(k: string, v: unknown): Filter; in(k: string, v: string[]): Filter; maybeSingle(): Res<CaseRow | null>; select(c: string): Res<CaseRow[] | null> } & Res<CaseRow[] | null>;
export type CaseTable = { select(c: string): Filter; update(v: Record<string, unknown>): Filter; upsert(v: Record<string, unknown>, o: { onConflict: string; ignoreDuplicates: boolean }): Res<null> };
export const caseTable = (c: { from(t: never): unknown }) => c.from('service_appraisals' as never) as CaseTable;
export function caseFromRow(r: CaseRow): AppraisalCase { return { ...(r.state as Omit<AppraisalCase, 'id' | 'dealerId' | 'chatId' | 'assignedTo'>), id: r.id, dealerId: r.dealership_id, chatId: r.chat_id, assignedTo: r.assigned_to }; }
export function caseState(c: AppraisalCase): Record<string, unknown> { const { id: _i, dealerId: _d, chatId: _c, assignedTo: _a, ...state } = c; return state; }

/** Real backend for one verified service-sign chat; reuses the Service Trade-Up scope check and submission. */
export function appraisalBackend(secret: string): AppraisalBackend {
  const t = tradeUpBackend(secret);
  const admin = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin;
  return {
    inChat: SERVICE_APPRAISAL_STORAGE_READY,
    async scope() { const s = await t.scope(); if (!s.chatId) throw new Error('Service offers are not available on this sign.'); return { dealerId: s.dealerId, chatId: s.chatId, submitted: s.submitted }; },
    submit: t.submit,
    async open(dealerId, chatId, request) {
      if (!SERVICE_APPRAISAL_STORAGE_READY) return;
      const a = await admin();
      const [chat, team, cfg] = await Promise.all([
        a.from('dave_qr_chats').select('conversation_id').eq('id', chatId).eq('dealership_id', dealerId).maybeSingle(),
        a.from('memberships').select('user_id,role,active,platform_granted').eq('dealership_id', dealerId).eq('active', true),
        (a.from('dave_qr_settings') as unknown as { select(c: string): { eq(k: string, v: string): { maybeSingle(): Res<{ appraisal_manager_id: string | null } | null> } } }).select('appraisal_manager_id').eq('dealership_id', dealerId).maybeSingle(),
      ]);
      if (!chat.data?.conversation_id) return;
      const staff: DeskStaff[] = (team.data ?? []).filter(m => !m.platform_granted).map(m => ({ id: m.user_id, dealerId, active: m.active, manager: ['owner', 'general_sales_manager', 'sales_manager'].includes(m.role), owner: m.role === 'owner' }));
      const to = appraisalRecipient(dealerId, staff, cfg.data?.appraisal_manager_id ?? null);
      const c = newCase('', dealerId, chatId, request, to?.id ?? null);
      await caseTable(a).upsert({ dealership_id: dealerId, chat_id: chatId, conversation_id: chat.data.conversation_id, assigned_to: c.assignedTo, state: caseState(c) }, { onConflict: 'chat_id', ignoreDuplicates: true });
    },
    async find(dealerId, chatId) {
      if (!SERVICE_APPRAISAL_STORAGE_READY) return null;
      const r = await caseTable(await admin()).select('id,dealership_id,chat_id,conversation_id,assigned_to,version,state').eq('chat_id', chatId).eq('dealership_id', dealerId).maybeSingle();
      return r.data ? caseFromRow(r.data) : null;
    },
  };
}
