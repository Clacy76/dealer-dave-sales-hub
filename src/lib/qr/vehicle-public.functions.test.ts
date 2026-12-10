import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ vehicle: null as Record<string, unknown> | null, dealer: { deleted_at: null } as Record<string, unknown> | null, photos: [] as { storage_path: string }[], sign: vi.fn(), tables: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  let validate = (value: unknown) => value;
  const builder = { middleware: () => builder, inputValidator: (fn: (value: unknown) => unknown) => { validate = fn; return builder; }, handler: (fn: (value: unknown) => unknown) => (args: { data: unknown }) => fn({ data: validate(args.data) }) };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  from: (table: string) => {
    mocks.tables(table);
    const query = { select: () => query, eq: () => query, order: () => query, limit: async () => ({ data: mocks.photos }), maybeSingle: async () => ({ data: table === 'vehicles' ? mocks.vehicle : mocks.dealer }) };
    return query;
  }, storage: { from: () => ({ createSignedUrl: mocks.sign }) },
} }));
import { qrVehicleDetails } from './vehicle-public.functions';
const read = qrVehicleDetails as unknown as (args: { data: { token: string } }) => Promise<{ photos: string[]; price: number | null } | null>;
const dealer = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
beforeEach(() => {
  vi.clearAllMocks();
  mocks.vehicle = { id: 'vehicle', dealership_id: dealer, year: 2023, make: 'Cadillac', model: 'XT5', status: 'available', missing_since: null, public_visible: false, price: 30000, source_photo_urls: ['https://images.example.com/front.jpg', 'https://images.example.com/rear.jpg'] };
  mocks.dealer = { deleted_at: null }; mocks.photos = [];
  mocks.sign.mockResolvedValue({ data: { signedUrl: 'https://storage.example.com/approved.jpg' } });
});
describe('actual public QR photo reader', () => {
  it('returns exact-token Richardson CSV pictures without publishing its price or reading private uploads', async () => {
    const result = await read({ data: { token: '146f578887044b74' } });
    expect(result?.photos).toEqual(['https://images.example.com/front.jpg', 'https://images.example.com/rear.jpg']);
    expect(result?.price).toBeNull(); expect(mocks.tables).not.toHaveBeenCalledWith('vehicle_photos');
  });
  it('keeps approved, dealer/vehicle-scoped uploads ahead of CSV pictures', async () => {
    if (mocks.vehicle) mocks.vehicle['public_visible'] = true;
    mocks.photos = [{ storage_path: `${dealer}/vehicle/approved.jpg` }, { storage_path: 'other/vehicle/private.jpg' }];
    expect((await read({ data: { token: '146f578887044b74' } }))?.photos).toEqual(['https://storage.example.com/approved.jpg']);
    expect(mocks.sign).toHaveBeenCalledTimes(1);
  });
  it('does not publish another dealer’s CSV pictures', async () => {
    if (mocks.vehicle) mocks.vehicle['dealership_id'] = 'another-dealer';
    expect((await read({ data: { token: '146f578887044b74' } }))?.photos).toEqual([]);
  });
  it('stops serving deleted dealerships', async () => {
    mocks.dealer = { deleted_at: '2026-12-10' };
    expect(await read({ data: { token: '146f578887044b74' } })).toBeNull();
  });
  it('rejects an invalid token before reading inventory', async () => {
    expect(await read({ data: { token: '../private' } })).toBeNull(); expect(mocks.tables).not.toHaveBeenCalled();
  });
});