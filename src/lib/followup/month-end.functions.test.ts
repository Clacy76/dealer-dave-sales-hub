import { describe, expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
import { monthEndAudience } from './month-end.functions';

const dealerId = '18e41ad9-fe06-407b-9533-d02c7c1830b9';
function client(manager = true, overrides: Record<string, unknown> = {}) {
  const scoped: string[] = [];
  const rows: Record<string, unknown> = {
    followup_enrollments: [{ customer_id: 'demo', status: 'active', stop_reason: null }],
    customers: [{ id: 'demo', first_name: 'DEMO', status: 'new', phone: 'demo-phone', contact_consent_at: '2026-11-01', vehicle_id: 'v' }],
    followup_consents: [{ customer_id: 'demo', status: 'granted', created_at: '2026-11-01' }],
    conversations: [], deals: [], followup_touches: [], vehicles: [{ id: 'v', year: 2026, make: 'DEMO', model: 'TEST' }],
    dealerships: { name: 'DEMO', timezone: 'America/Chicago' }, followup_settings: { paused: false, max_touches_per_week: 3 }, followup_templates: [], ...overrides,
  };
  const sb = { rpc: vi.fn().mockResolvedValue({ data: manager, error: null }), from: vi.fn((table: string) => {
    const result = { data: rows[table], error: null };
    const chain: Record<string, unknown> = { then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve) };
    for (const method of ['select', 'eq', 'limit', 'order', 'single', 'maybeSingle']) chain[method] = (...args: unknown[]) => { if (method === 'eq' && (args[0] === 'dealership_id' || (table === 'dealerships' && args[0] === 'id'))) scoped.push(String(args[1])); return chain; };
    return chain;
  }) };
  return { sb, scoped };
}
const run = (sb: unknown) => (monthEndAudience as unknown as (x: unknown) => Promise<any>)({ data: { dealershipId: dealerId, channel: 'sms' }, context: { supabase: sb, userId: 'verified-user' } });
describe('Month-end read-only authorization boundary', () => {
  it('denies ordinary staff before reading customers', async () => { const { sb } = client(false); await expect(run(sb)).rejects.toThrow('Only dealership owners'); expect(sb.from).not.toHaveBeenCalled(); });
  it('returns actual scoped enrollment without writes, scheduler or provider calls', async () => { const { sb, scoped } = client(); const result = await run(sb); expect(result.leads).toHaveLength(1); expect(result.leads[0]).toMatchObject({ consent: 'granted', enrollment: 'active', takeover: false }); expect(result.delivery).toBe('blocked'); expect(scoped).toHaveLength(10); expect(new Set(scoped)).toEqual(new Set([dealerId])); expect(sb.rpc).toHaveBeenCalledExactlyOnceWith('is_dealer_manager', { _u: 'verified-user', _d: dealerId }); });
  it('does not confuse contact sharing with channel consent', async () => { const { sb } = client(true, { followup_consents: [] }); expect((await run(sb)).leads[0].consent).toBe('none'); });
  it('fresh takeover and funded deal suppress the lead', async () => { const { sb } = client(true, { conversations: [{ customer_id: 'demo', handler: 'staff', taken_over_by: 'staff' }], deals: [{ customer_id: 'demo', status: 'funded' }] }); expect((await run(sb)).leads[0]).toMatchObject({ takeover: true, purchased: true }); });
  it('latest revocation remains revoked', async () => { const { sb } = client(true, { followup_consents: [{ customer_id: 'demo', status: 'revoked', created_at: '2026-11-02' }, { customer_id: 'demo', status: 'granted', created_at: '2026-11-01' }] }); expect((await run(sb)).leads[0].consent).toBe('revoked'); });
  it('truncated snapshots fail closed', async () => { const { sb } = client(true, { customers: Array.from({ length: 1000 }, () => ({ id: 'demo' })) }); await expect(run(sb)).rejects.toThrow('safe review limit'); });
  it('missing settings cannot invent contact rules', async () => { const { sb } = client(true, { followup_settings: null }); await expect(run(sb)).rejects.toThrow('contact rules'); });
});