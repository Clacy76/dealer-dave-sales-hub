import { describe, expect, it } from 'vitest';
import { richardsonPrintedAvailable } from './native-availability';
const dealer = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6', token = '146f578887044b74';
const vehicle = { id: 'car', dealership_id: dealer, public_token: token, status: 'available', missing_since: null, public_visible: false };
const destination = { vehicle_id: 'car', dealership_id: dealer, external_dealer_id: dealer, external_vehicle_id: token, destination_url: `https://newlook.dealeriq.co/v/${token}`, status: 'verified', verified_at: '2026-12-10' };
const connection = { dealership_id: dealer, external_dealer_id: dealer, path_pattern: '/v/{vehicle_id}', allowed_origin: 'https://newlook.dealeriq.co' };
describe('Richardson printed QR availability', () => {
  it('available CSV cars can chat without changing customer-display approval', () => {
    expect(richardsonPrintedAvailable(token, vehicle, destination, connection)).toBe(true);
    expect(vehicle.public_visible).toBe(false);
  });
  it.each(['sold', 'hidden', 'archived'])('keeps %s cars unavailable', status => {
    expect(richardsonPrintedAvailable(token, { ...vehicle, status }, destination, connection)).toBe(false);
  });
  it('keeps missing cars unavailable', () => {
    expect(richardsonPrintedAvailable(token, { ...vehicle, missing_since: '2026-12-10' }, destination, connection)).toBe(false);
  });
  it('does not override another dealership', () => {
    expect(richardsonPrintedAvailable(token, { ...vehicle, dealership_id: 'other' }, destination, connection)).toBeNull();
  });
  it.each([{ vehicle_id: 'other' }, { dealership_id: 'other' }, { status: 'pending' }, { verified_at: null }, { destination_url: 'https://example.com/car' }, { external_vehicle_id: 'another-token' }])('requires the exact verified destination %j', change => {
    expect(richardsonPrintedAvailable(token, vehicle, { ...destination, ...change }, connection)).toBeNull();
  });
  it('requires the owner-approved native connection', () => {
    expect(richardsonPrintedAvailable(token, vehicle, destination, { ...connection, allowed_origin: 'https://example.com' })).toBeNull();
    expect(richardsonPrintedAvailable(token, vehicle, null, connection)).toBeNull();
  });
});