import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), eq: vi.fn(), one: vi.fn(), limit: vi.fn(), getUser: vi.fn() }));
vi.mock('@tanstack/react-start/server', () => ({ getRequestHeader: () => 'Bearer fixture' }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: m.rpc, auth: { getUser: m.getUser } }) }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: m.from } }));
import { authorizeShopping } from '@/lib/dave/shopping.server';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('SUPABASE_URL', 'https://fixture.invalid');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'fixture');
  m.getUser.mockResolvedValue({ error: null, data: { user: { id: 'shopper-a', email: 'shopper@example.test', email_confirmed_at: '2026-12-03', is_anonymous: false } } });
  m.rpc.mockImplementation(async (fn: string) => {
    if (fn === 'business_card_shopper_access') return { error: null, data: true };
    return { error: null, data: [{ display_name: 'Verified Rep' }] };
  });
  m.from.mockImplementation((table: string) => {
    const q = {
      select: () => q,
      eq: (...args: unknown[]) => { m.eq(table, ...args); return q; },
      maybeSingle: () => m.one(table),
      limit: () => m.limit(table),
    };
    return q;
  });
  m.one.mockImplementation(async (table: string) => ({ data: table === 'business_cards' ? { dealership_id: 'dealer-a', user_id: 'rep-a', display_name: 'Verified Rep' } : { name: 'Verified Dealer' } }));
  m.limit.mockResolvedValue({ data: [{ id: 'membership-a' }] });
});
afterEach(() => vi.unstubAllEnvs());

describe('existing salesperson card authorization (read-only fixtures)', () => {
  it('preserves verified rep and dealer without inventing an original vehicle', async () => {
    const result = await authorizeShopping({ kind: 'card', access: 'fixturecard' });
    expect(m.rpc).toHaveBeenCalledWith('business_card_shopper_access', { _token: 'fixturecard' });
    expect(m.rpc).toHaveBeenCalledWith('public_card', { _token: 'fixturecard' });
    expect(m.eq).toHaveBeenCalledWith('business_cards', 'active', true);
    expect(m.eq).toHaveBeenCalledWith('memberships', 'dealership_id', 'dealer-a');
    expect(m.eq).toHaveBeenCalledWith('memberships', 'user_id', 'rep-a');
    expect(m.eq).toHaveBeenCalledWith('memberships', 'active', true);
    expect(result).toMatchObject({ dealerId: 'dealer-a', dealer: 'Verified Dealer', salesperson: 'Verified Rep', originalToken: null, transcript: [] });
  });

  it('rejects an unverified account before card access or privileged reads', async () => {
    m.getUser.mockResolvedValue({ error: null, data: { user: { id: 'shopper-a', email: 'shopper@example.test' } } });
    await expect(authorizeShopping({ kind: 'card', access: 'fixturecard' })).rejects.toThrow('Verify your email');
    expect(m.rpc).not.toHaveBeenCalled();
    expect(m.from).not.toHaveBeenCalled();
  });

  it('rejects a verified account without required contact consent before card reads', async () => {
    m.rpc.mockResolvedValue({ error: null, data: false });
    await expect(authorizeShopping({ kind: 'card', access: 'fixturecard' })).rejects.toThrow('verified customer sign-up');
    expect(m.rpc).toHaveBeenCalledExactlyOnceWith('business_card_shopper_access', { _token: 'fixturecard' });
    expect(m.from).not.toHaveBeenCalled();
  });

  it('rejects invalid cards before privileged reads', async () => {
    m.rpc.mockImplementation(async (fn: string) => fn === 'business_card_shopper_access'
      ? { error: null, data: true }
      : { error: { message: 'denied' }, data: null });
    await expect(authorizeShopping({ kind: 'card', access: 'badcard' })).rejects.toThrow('unavailable');
    expect(m.from).not.toHaveBeenCalled();
  });

  it('rejects a rep without active membership at that dealer', async () => {
    m.limit.mockResolvedValue({ data: [] });
    await expect(authorizeShopping({ kind: 'card', access: 'fixturecard' })).rejects.toThrow('salesperson is unavailable');
    expect(m.one).not.toHaveBeenCalledWith('dealerships');
  });
});
