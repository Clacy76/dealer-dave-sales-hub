import { describe, expect, it, vi } from 'vitest';
import { qrEntryPath, verifiedShopper, requireQrVerifiedContract } from './qr-entry';
import { requireQrShopper } from './qr-entry.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

describe('verified QR boundary', () => {
  it('does not trust an unconfirmed or anonymous identity', () => {
    expect(verifiedShopper({ id: 'u', email: 'shopper@example.test' })).toBe(false);
    expect(verifiedShopper({ id: 'u', email: 'shopper@example.test', email_confirmed_at: '2026-11-21', is_anonymous: true })).toBe(false);
    expect(verifiedShopper({ id: 'u', email: 'shopper@example.test', email_confirmed_at: '2026-11-21' })).toBe(true);
  });
  it('preserves only exact public dealer/vehicle context through verification and install', () => {
    expect(qrEntryPath({ kind: 'vehicle', token: '478afec8180147ba' })).toBe('/v/478afec8180147ba');
    expect(qrEntryPath({ kind: 'sign', token: '8024f169ea109987e14907f0eb65a5a2', selected: '478afec8180147ba' })).toBe('/talk/8024f169ea109987e14907f0eb65a5a2?v=478afec8180147ba');
    expect(qrEntryPath({kind:'sign',token:'8024f169ea109987e14907f0eb65a5a2',selected:'478afec8180147ba',source:'website'})).toBe('/talk/8024f169ea109987e14907f0eb65a5a2?v=478afec8180147ba&src=website');
    expect(() => qrEntryPath({ kind: 'vehicle', token: 'https://attacker.test' })).toThrow();
    expect(() => qrEntryPath({ kind: 'sign', token: 'a'.repeat(64) })).toThrow();
    expect(() => qrEntryPath({ kind: 'sign', token: 'a'.repeat(32), selected: '?secret=stolen' })).toThrow();
  });
  it('vehicle QR chat is open for verified shoppers (owner-directed Nov 24)', () => {
    expect(requireQrVerifiedContract).not.toThrow();
  });
  it('revalidates returning identity: verified email passes, unverified is refused', async () => {
    const ok = { auth: { getUser: vi.fn().mockResolvedValue({ error: null, data: { user: { id: 'u', email: 'Shopper@Example.test', email_confirmed_at: '2026-11-21' } } }) } } as unknown as SupabaseClient<Database>;
    await expect(requireQrShopper(ok)).resolves.toEqual({ id: 'u', email: 'shopper@example.test' });
    const no = { auth: { getUser: vi.fn().mockResolvedValue({ error: null, data: { user: { id: 'u', email: 'shopper@example.test' } } }) } } as unknown as SupabaseClient<Database>;
    await expect(requireQrShopper(no)).rejects.toThrow('Verify your email');
  });
});
import { requireSignShopper } from './qr-entry.server';
import { entryReady } from './qr-entry';
vi.mock('@/lib/consumer/qr-entry',async o=>({...(await o<typeof import('@/lib/consumer/qr-entry')>()),HILINE_WEBSITE_BINDING_READY:false})); // these tests pin the switched-off gate
describe('account-bound sign chat boundary', () => {
  const user = { id: 'u', email: 'shopper@example.test', email_confirmed_at: '2026-11-23' };
  const client = (u: unknown, access: unknown = true) => {
    const rpc = vi.fn().mockResolvedValue({ data: access, error: null });
    return { sb: { auth: { getUser: vi.fn().mockResolvedValue({ error: null, data: { user: u } }) }, rpc } as unknown as SupabaseClient<Database>, rpc };
  };
  const S = 'a'.repeat(64);
  it('stays locked until the binding SQL is applied', async () => {
    const { sb, rpc } = client(user);
    await expect(requireSignShopper(sb, S)).rejects.toThrow('setup is pending');
    expect(rpc).not.toHaveBeenCalled();
    expect(entryReady('sign')).toBe(false);
  });
  it('rejects unverified shoppers before any chat call', async () => {
    const { sb, rpc } = client({ id: 'u', email: 'x@example.test' });
    await expect(requireSignShopper(sb, S, true)).rejects.toThrow('Verify your email');
    expect(rpc).not.toHaveBeenCalled();
  });
  it('asks the database, as the caller, whether this chat is theirs', async () => {
    const { sb, rpc } = client(user, true);
    await expect(requireSignShopper(sb, S, true)).resolves.toMatchObject({ id: 'u' });
    expect(rpc).toHaveBeenCalledWith('dave_qr_verified_access', { _secret: S });
  });
  it('refuses another account\u2019s or a legacy anonymous chat secret', async () => {
    const { sb } = client(user, false);
    await expect(requireSignShopper(sb, S, true)).rejects.toThrow('different or expired');
  });
  it('allows start (no secret yet) only for a verified shopper', async () => {
    const { sb, rpc } = client(user);
    await expect(requireSignShopper(sb, null, true)).resolves.toMatchObject({ id: 'u' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('opens vehicle QR chats for verified shoppers', () => { expect(entryReady('vehicle', true)).toBe(true); });
});
