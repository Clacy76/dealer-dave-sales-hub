import { verifiedShopper } from './qr-entry';

export const DEFAULT_COMPLETION_EMAIL = true;
export const COMPLETION_EMAIL_READY = false;
export const COMPLETION_EMAIL_PENDING = 'Automatic email is not active yet. Your choice stays on this device until secure chat completion is available.';
export function completionEmailPreference(saved: string | null): boolean {
  return saved === 'false' ? false : DEFAULT_COMPLETION_EMAIL;
}
/** A greeting, unfinished customer turn or empty session is not a completed exchange. */
export function hasCompletedExchange(turns: { role: string; body: string }[]): boolean {
  let customer = false;
  for (const turn of turns) {
    if (!turn.body.trim()) continue;
    if (turn.role === 'customer') customer = true;
    if (customer && (turn.role === 'dave' || turn.role === 'assistant')) return true;
  }
  return false;
}
/** Future adapter must obtain this immutable receipt and the saved choice under caller RLS.
 * Browser close, voice stop, inactivity and lead submission are NOT completion receipts. */
export type CompletedChatReceipt = {
  chatId: string; consumerUserId: string; dealershipId: string;
  state: 'active' | 'completed' | 'ended'; emailOnCompletion: boolean;
  turns: { role: string; body: string }[];
};
export function completionDeliveryPlan(user: { id: string; email?: string; email_confirmed_at?: string; is_anonymous?: boolean }, receipt: CompletedChatReceipt) {
  if (!verifiedShopper(user) || !user.email || receipt.consumerUserId !== user.id || !receipt.dealershipId) throw new Error('Verified conversation ownership is required');
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(receipt.chatId)) throw new Error('Invalid conversation');
  if (receipt.state !== 'completed' && receipt.state !== 'ended') return { send: false as const, reason: 'not_completed' as const };
  if (!receipt.emailOnCompletion) return { send: false as const, reason: 'opted_out' as const };
  if (!hasCompletedExchange(receipt.turns)) return { send: false as const, reason: 'empty_session' as const };
  return { send: true as const, email: user.email.toLowerCase(), url: `https://newlook.dealeriq.co/my-chats?chatId=${receipt.chatId}`, key: `shopper-chat-completed:${user.id}:${receipt.chatId}` };
}