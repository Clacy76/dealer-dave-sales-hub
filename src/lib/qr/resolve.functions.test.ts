import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), reads: vi.fn(), rows: {} as Record<string, Record<string, unknown> | null> }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  let validate = (value: unknown) => value;
  const builder = { inputValidator: (fn: (value: unknown) => unknown) => { validate = fn; return builder; }, handler: (fn: (value: unknown) => unknown) => (args: { data: unknown }) => fn({ data: validate(args.data) }) };
  return builder;
} }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: mocks.rpc }) }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: (table: string) => {
  mocks.reads(table);
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: mocks.rows[table] ?? null, error: null }) };
  return query;
} } }));
import { resolveQr } from './resolve.functions';
const read = resolveQr as unknown as (args: { data: { token: string } }) => Promise<{ available: boolean; target: string | null; found: boolean }>;
const dealer = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6', token = '146f578887044b74';
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv('SUPABASE_URL', 'https://fixture.invalid'); vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'fixture');
  mocks.rpc.mockResolvedValue({ data: [{ available: false, target_url: null, vehicle_title: 'Cadillac XT5', dealership_name: 'Richardson' }], error: null });
  mocks.rows = {
    vehicles: { id: 'car', dealership_id: dealer, public_token: token, status: 'available', missing_since: null },
    vehicle_destinations: { vehicle_id: 'car', dealership_id: dealer, external_dealer_id: dealer, external_vehicle_id: token, destination_url: `https://newlook.dealeriq.co/v/${token}`, status: 'verified', verified_at: '2026-12-10' },
    print_connections: { dealership_id: dealer, external_dealer_id: dealer, path_pattern: '/v/{vehicle_id}', allowed_origin: 'https://newlook.dealeriq.co' },
  };
});
afterEach(() => vi.unstubAllEnvs());
describe('permanent QR availability wiring', () => {
  it('corrects legacy customer-display false for verified available Richardson CSV cars', async () => {
    expect(await read({ data: { token } })).toMatchObject({ found: true, target: null, available: true });
    expect(mocks.rpc).toHaveBeenCalledWith('resolve_vehicle_qr', { _token: token });
  });
  it('keeps missing Richardson stock unavailable', async () => {
    const vehicle = mocks.rows['vehicles']; if (vehicle) vehicle['missing_since'] = '2026-12-10';
    expect((await read({ data: { token } })).available).toBe(false);
  });
  it('leaves non-Richardson resolver decisions alone', async () => {
    mocks.rows['vehicles'] = null;
    expect((await read({ data: { token } })).available).toBe(false);
    expect(mocks.reads).not.toHaveBeenCalledWith('vehicle_destinations');
  });
  it('preserves verified external redirects without using the native exception', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ available: true, target_url: 'https://dealer.example.com/existing-car' }], error: null });
    expect((await read({ data: { token } })).target).toBe('https://dealer.example.com/existing-car');
    expect(mocks.reads).not.toHaveBeenCalled();
  });
  it('does not read private records when the public resolver rejects a token or deleted dealership', async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    expect((await read({ data: { token } })).found).toBe(false);
    expect(mocks.reads).not.toHaveBeenCalled();
  });
  it('does not bypass an unverified mapping', async () => {
    const destination = mocks.rows['vehicle_destinations']; if (destination) destination['status'] = 'pending';
    expect((await read({ data: { token } })).available).toBe(false);
  });
});