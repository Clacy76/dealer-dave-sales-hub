import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { completionDeliveryPlan, type CompletedChatReceipt } from './chat-completion';

/** Preparation only: no production adapter/call site exists until isolated completion approval.
 * readReceipt must re-read an immutable completed session + saved email choice under caller RLS.
 * No browser-provided recipient, transcript, URL, tenant, choice or completion ID is accepted. */
export async function deliverCompletedShopperChat(
  sb: SupabaseClient<Database>, chatId: string,
  readReceipt: (sb: SupabaseClient<Database>, chatId: string) => Promise<CompletedChatReceipt | null>,
) {
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) throw new Error('Verify your email before receiving your conversation');
  // Check confirmed identity before reading any session.
  const { verifiedShopper } = await import('./qr-entry');
  if (!verifiedShopper(data.user)) throw new Error('Verify your email before receiving your conversation');
  const receipt = await readReceipt(sb, chatId);
  if (!receipt || receipt.chatId !== chatId) throw new Error('This conversation is not in your account');
  const plan = completionDeliveryPlan(data.user, receipt);
  if (!plan.send) return { sent: false as const, reason: plan.reason };
  const { sendTemplateEmail } = await import('@/lib/email-templates/send-email');
  return sendTemplateEmail('shopper-chat-link', plan.email, { templateData: { url: plan.url, completed: true }, idempotencyKey: plan.key });
}