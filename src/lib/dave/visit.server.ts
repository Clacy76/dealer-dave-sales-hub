import { createClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';
import { planVisit, executeVisit, type VisitMessage, type VisitRequest, type VisitResult } from './visit';
import { CUSTOMER_QR_SUBMISSION_ENABLED } from '../release-gates';

export type VisitChat = { token: string; submitted: boolean; transcript: VisitMessage[] };
export type VisitTools = { get: (secret: string) => Promise<VisitChat>; submit: (secret: string, input: Record<string, Json>) => Promise<boolean> };
/** Uses only the deployed atomic vehicle_chat_submit contract. No privileged multi-write bypass. */
export function deployedTools(kind: 'vehicle' | 'sign' = 'vehicle'): VisitTools {
  const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw Error('Request service unavailable');
  const sb = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
    const h = new Headers(init?.headers);
    if (key.startsWith('sb_') && h.get('Authorization') === `Bearer ${key}`) h.delete('Authorization');
    h.set('apikey', key); return fetch(input, { ...init, headers: h });
  } } });
  return {
    async get(secret) {
      if(kind==='sign') {
        const {authorizeShopping}=await import('./shopping.server');const ctx=await authorizeShopping({kind:'sign',access:secret});
        const {supabaseAdmin:a}=await import('@/integrations/supabase/client.server');
        const r=await a.from('dave_qr_chats').select('conversation_id').eq('id',ctx.signChatId??'').maybeSingle();
        if(r.error||!r.data)throw Error('Chat expired');
        return {token:'',submitted:!!r.data.conversation_id,transcript:ctx.transcript};
      }
      const r = await sb.rpc('vehicle_chat_get', { _secret: secret });
      if (r.error || !r.data) throw Error('Chat expired');
      return r.data as unknown as VisitChat;
    },
    async submit(secret, input) {
      const r = await sb.rpc(kind==='sign'?'dave_qr_submit':'vehicle_chat_submit', { _secret: secret, _input: input });
      if (r.error) throw Error('Request not confirmed');
      return typeof r.data === 'object' && r.data !== null && !Array.isArray(r.data) && r.data['queued'] === true;
    },
  };
}
export function visitPayload(r: VisitRequest, timezone: string): Record<string, Json> {
  const context = r.kind === 'on_lot' ? `Request vehicle key and optional bottled water. Find customer: ${r.location}.` : r.kind === 'pricing' ? 'Consented desk pricing/payment/savings verification; no savings promised.' : `Requested ${r.time} (${timezone}); PENDING, staff must confirm availability/hours.`;
  // Deployed RPC stores this as a note and copies the transcript (payment/vehicle context).
  return { name: r.name, email: r.email, phone: r.phone, consent: true, followup: false, appointment: r.kind === 'pricing' ? 'none' : 'test_drive', time: context.slice(0, 200), trade: '' };
}
/** Shared real text/voice boundary; injected tools in tests never notify staff. */
export async function visitTurn(secret: string, selected: string, messages: VisitMessage[], price: number | null, timezone = 'dealership local time', tools?: VisitTools, enabled = CUSTOMER_QR_SUBMISSION_ENABLED) {
  // A new explicit selection must not reuse consent/details granted for a different car.
  let selectionIndex = -1;
  messages.forEach((m, i) => { if ((m.role === 'customer' || m.role === 'user') && /^\[Vehicle selection:/.test(m.body)) selectionIndex = i; });
  const plan = planVisit(selectionIndex < 0 ? messages : messages.slice(selectionIndex), price);
  if (!plan) return null;
  if (!plan.request) return plan.reply;
  const lastDave = [...messages].reverse().find(m => m.role === 'dave' || m.role === 'assistant');
  if (lastDave && /couldn’t send|couldn't send|current request service requires/i.test(lastDave.body)) {
    const latest = messages[messages.length - 1]?.body ?? '';
    if (!/\b(?:retry|try again|send again)\b/i.test(latest) && !/@|(?:\+?\d[\d ()-]{6,}\d)/.test(latest)) return null;
  }
  return executeVisit(plan, async request => {
    if (!enabled) return { queued: false, blocked: 'release_gate' };
    const t = tools ?? deployedTools();
    const chat = await t.get(secret); // Hashed secret revalidated before any mutation.
    if (chat.submitted) return { queued: true, duplicate: true };
    if (selected !== chat.token) return { queued: false, blocked: 'selected_vehicle' };
    if (!request.email || !request.phone) return { queued: false, blocked: 'contact_contract' };
    return { queued: await t.submit(secret, visitPayload(request, timezone)) } satisfies VisitResult;
  });
}