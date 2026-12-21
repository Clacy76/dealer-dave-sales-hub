/** Synthetic in-memory stand-in for the dealership backend. No real store, VIN, customer, sign or database is touched. */
import { applyDeskAction, appraisalRecipient, newCase, type Actor, type AppraisalCase, type DeskAction, type DeskStaff, type Proposal } from '@/lib/dave/appraisal';
import { appraisalStatus, requestAppraisal, type AppraisalBackend } from '@/lib/dave/appraisal.server';

export const STORE_A = 'synthetic-store-a', STORE_B = 'synthetic-store-b';
export const DESK = '00000000-0000-4000-8000-0000000000d1', USED = '00000000-0000-4000-8000-0000000000u1'.replace('u', 'a'), REP = '00000000-0000-4000-8000-0000000000e1', OTHER_MGR = '00000000-0000-4000-8000-0000000000b1';
export const INVENTORY: Record<string, NonNullable<Proposal['vehicle']>> = {
  'SYN-001': { token: 'a'.repeat(16), title: '2023 Volkswagen Atlas SE', stock: 'SYN-001', price: 30000 },
  'SYN-002': { token: 'b'.repeat(16), title: '2022 Volkswagen Tiguan S', stock: 'SYN-002', price: 24000 },
};
export function fixtureStore(opts: { usedCarManager?: string | null; inChat?: boolean; failSubmits?: number; managers?: boolean } = {}) {
  const cases = new Map<string, AppraisalCase>(), queue: { chatId: string; dealerId: string; input: Record<string, unknown> }[] = [];
  let n = 0, failures = opts.failSubmits ?? 0;
  const staff: DeskStaff[] = opts.managers === false ? [] : [{ id: DESK, dealerId: STORE_A, active: true, manager: true, owner: true }, { id: USED, dealerId: STORE_A, active: true, manager: true }, { id: OTHER_MGR, dealerId: STORE_B, active: true, manager: true, owner: true }];
  const conv = (chatId: string) => `conv-${chatId}`;
  function backend(chatId: string, dealerId = STORE_A): AppraisalBackend {
    return {
      inChat: opts.inChat ?? true,
      scope: async () => ({ dealerId, chatId, submitted: queue.some(q => q.chatId === chatId) }),
      submit: async input => { if (failures-- > 0) throw new Error('network'); if (!staff.some(s => s.dealerId === dealerId && s.manager)) throw new Error('No authorized team is configured'); queue.push({ chatId, dealerId, input: input as Record<string, unknown> }); return true; },
      open: async (d, c, request) => { if ([...cases.values()].some(x => x.chatId === c)) return; const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`; cases.set(id, newCase(id, d, c, request, appraisalRecipient(d, staff, opts.usedCarManager ?? null)?.id ?? null)); },
      find: async (d, c) => [...cases.values()].find(x => x.chatId === c && x.dealerId === d) ?? null,
    };
  }
  const shopper = (chatId: string, dealerId = STORE_A) => ({
    ask: ({ data }: { data: Parameters<typeof requestAppraisal>[1] }) => requestAppraisal(backend(chatId, dealerId), data),
    check: () => appraisalStatus(backend(chatId, dealerId)),
  });
  const desk = (actor: Actor) => ({
    cases: async ({ data }: { data: { dealershipId: string; conversationIds: string[] } }) => ({ ready: true, cases: actor.dealerId !== data.dealershipId || !actor.manager ? [] : [...cases.values()].filter(c => c.dealerId === data.dealershipId && data.conversationIds.includes(conv(c.chatId))).map(c => ({ conversationId: conv(c.chatId), case: c })) }),
    act: async ({ data }: { data: { id: string; action: DeskAction } }) => {
      const c = cases.get(data.id); if (!c || c.dealerId !== actor.dealerId) throw new Error('This appraisal is not available to you.');
      const next = applyDeskAction(c, actor, data.action, { now: new Date(), storeStaff: [DESK, USED, REP], vehicle: data.action.do === 'work' ? INVENTORY[data.action.stock] ?? null : null });
      cases.set(data.id, next); return next;
    },
    upload: async (dealershipId: string, caseId: string) => `${dealershipId}/appraisals/${caseId}/synthetic.jpg`,
  });
  return { cases, queue, staff, backend, shopper, desk, conv };
}
