import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: () => { throw new Error('db must not be reached'); } } }));
import { requireWebsiteGuest } from './qr-entry.server';
describe('website guest access is limited to reviewed website signs', () => {
  it('rejects a printed/other sign token as guest', async () => {
    await expect(requireWebsiteGuest('0'.repeat(32), null)).rejects.toThrow('Guest chat is not available here');
  });
  it('refuses Hi Line guest starts after the required verified-intake change', async () => {
    await expect(requireWebsiteGuest('8024f169ea109987e14907f0eb65a5a2', null)).rejects.toThrow('requires verified email and contact phone');
  });
  it('rejects malformed secrets before any lookup', async () => {
    await expect(requireWebsiteGuest('8024f169ea109987e14907f0eb65a5a2', 'nope')).rejects.toThrow('requires verified email and contact phone');
  });
});
