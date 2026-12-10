import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ destination: null as Record<string, unknown> | null, connection: null as Record<string, unknown> | null, error: null as string | null, from: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: (table: string) => {
  m.from(table);
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({data: table === 'vehicle_destinations' ? m.destination : m.connection, error: m.error}) };
  return q;
} } }));
import { printedVehiclePriceApproved } from './vehicle-pricing.server';
const dealer = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6', token = '426e109f620e48bf';
const vehicle = { id: 'atlas', dealership_id: dealer, public_token: token, status: 'available', missing_since: null };
beforeEach(() => {
  vi.clearAllMocks(); m.error = null;
  m.destination = { vehicle_id: 'atlas', dealership_id: dealer, external_dealer_id: dealer, external_vehicle_id: token, destination_url: `https://newlook.dealeriq.co/v/${token}`, status: 'verified', verified_at: '2026-12-10' };
  m.connection = { dealership_id: dealer, external_dealer_id: dealer, path_pattern: '/v/{vehicle_id}', allowed_origin: 'https://newlook.dealeriq.co' };
});
it('approves the exact verified native printed vehicle', async () => { expect(await printedVehiclePriceApproved(token, vehicle)).toBe(true); });
it.each([{dealership_id: 'other'}, {public_token: 'another-token'}, {status: 'sold'}, {missing_since: '2026-12-10'}])('rejects invalid vehicle scope %j', async change => { expect(await printedVehiclePriceApproved(token, {...vehicle, ...change})).toBe(false); });
it.each([{vehicle_id: 'other'}, {external_vehicle_id: 'other'}, {status: 'pending'}, {destination_url: 'https://example.com'}, {verified_at: null}])('rejects invalid destination %j', async change => { m.destination = {...m.destination, ...change}; expect(await printedVehiclePriceApproved(token, vehicle)).toBe(false); });
it('fails closed when the approval read fails', async () => { m.error = 'unavailable'; expect(await printedVehiclePriceApproved(token, vehicle)).toBe(false); });