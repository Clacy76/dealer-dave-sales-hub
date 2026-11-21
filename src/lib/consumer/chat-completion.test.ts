import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { completionDeliveryPlan, completionEmailPreference, COMPLETION_EMAIL_READY, type CompletedChatReceipt } from './chat-completion';
import { deliverCompletedShopperChat } from './chat-completion.server';
const mail = vi.hoisted(() => vi.fn());
vi.mock('@/lib/email-templates/send-email', () => ({ sendTemplateEmail: mail }));
const id = '11111111-1111-4111-8111-111111111111';
const user = { id: 'shopper-a', email: 'Verified@example.test', email_confirmed_at: '2026-11-21' };
const receipt: CompletedChatReceipt = { chatId: id, consumerUserId: user.id, dealershipId: 'dealer-a', state: 'ended', emailOnCompletion: true, turns: [{ role: 'customer', body: 'Question' }, { role: 'dave', body: 'Answer' }] };
const getUser = vi.fn(), read = vi.fn();
const sb = { auth: { getUser } } as unknown as SupabaseClient<Database>;
beforeEach(() => { vi.clearAllMocks(); getUser.mockResolvedValue({ error: null, data: { user } }); read.mockResolvedValue(receipt); mail.mockResolvedValue({ sent: true }); });
describe('completion-only delivery preparation, mocked durable receipt and mail', () => {
  it('defaults on but preserves an optional off choice and stays inactive without an adapter', () => {
    expect(completionEmailPreference(null)).toBe(true); expect(completionEmailPreference('false')).toBe(false); expect(COMPLETION_EMAIL_READY).toBe(false);
  });
  it.each(['completed', 'ended'] as const)('sends a secure link only after %s to the revalidated verified shopper', async state => {
    read.mockResolvedValue({ ...receipt, state });
    await expect(deliverCompletedShopperChat(sb, id, read)).resolves.toEqual({ sent: true });
    expect(read).toHaveBeenCalledWith(sb, id);
    expect(mail).toHaveBeenCalledExactlyOnceWith('shopper-chat-link', 'verified@example.test', { templateData: { completed: true, url: `https://newlook.dealeriq.co/my-chats?chatId=${id}` }, idempotencyKey: `shopper-chat-completed:shopper-a:${id}` });
  });
  it('never emails on active turns, a voice stop or a merely submitted lead', async () => {
    read.mockResolvedValue({ ...receipt, state: 'active' });
    expect(await deliverCompletedShopperChat(sb, id, read)).toEqual({ sent: false, reason: 'not_completed' }); expect(mail).not.toHaveBeenCalled();
  });
  it('respects the saved optional off choice', async () => {
    read.mockResolvedValue({ ...receipt, emailOnCompletion: false });
    expect(await deliverCompletedShopperChat(sb, id, read)).toEqual({ sent: false, reason: 'opted_out' }); expect(mail).not.toHaveBeenCalled();
  });
  it('never emails empty or unfinished sessions', async () => {
    for (const turns of [[], [{ role: 'dave', body: 'Hello' }], [{ role: 'customer', body: 'Question' }]]) {
      read.mockResolvedValue({ ...receipt, turns });
      expect(await deliverCompletedShopperChat(sb, id, read)).toEqual({ sent: false, reason: 'empty_session' });
    }
    expect(mail).not.toHaveBeenCalled();
  });
  it('uses one stable completion key across retries and completed/ended notifications', async () => {
    await deliverCompletedShopperChat(sb, id, read); read.mockResolvedValue({ ...receipt, state: 'completed' }); await deliverCompletedShopperChat(sb, id, read);
    expect(mail.mock.calls[0]?.[2]).toEqual(mail.mock.calls[1]?.[2]);
  });
  it('preserves provider suppression rather than retrying around it', async () => {
    mail.mockResolvedValue({ sent: false, reason: 'recipient_suppressed' });
    expect(await deliverCompletedShopperChat(sb, id, read)).toEqual({ sent: false, reason: 'recipient_suppressed' }); expect(mail).toHaveBeenCalledOnce();
  });
  it('denies unverified identity before reading a transcript', async () => {
    getUser.mockResolvedValue({ error: null, data: { user: { id: user.id, email: user.email } } });
    await expect(deliverCompletedShopperChat(sb, id, read)).rejects.toThrow('Verify your email'); expect(read).not.toHaveBeenCalled(); expect(mail).not.toHaveBeenCalled();
  });
  it('denies cross-account, mismatched session, absent receipt and missing dealer binding', async () => {
    for (const value of [null, { ...receipt, chatId: '22222222-2222-4222-8222-222222222222' }, { ...receipt, consumerUserId: 'shopper-b' }, { ...receipt, dealershipId: '' }]) {
      read.mockResolvedValue(value); await expect(deliverCompletedShopperChat(sb, id, read)).rejects.toThrow();
    }
    expect(mail).not.toHaveBeenCalled();
  });
  it('rejects anonymous accounts even if an email happens to be confirmed', () => {
    expect(() => completionDeliveryPlan({ ...user, is_anonymous: true }, receipt)).toThrow('ownership');
  });
});