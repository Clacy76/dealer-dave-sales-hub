import { describe, it, expect } from 'vitest';
import { filterShoppingInventory, shoppingFiltersFromMessages, storeBodyCounts, type ScopedVehicle } from './shopping';
import { vehicleFit } from './needs';
const base = { dealerId: 'h', status: 'available', missing: null, publicVisible: true, vin: null, stock: null, price: null, mileage: null, seats: null, photo: null, lastSeen: null, towingVerified: false } as const;
const lot = [
  { ...base, token: 'm2', title: '2019 BMW M2 Competition', body: 'Coupe' },
  { ...base, token: 'f350', title: '2019 Ford Super Duty F-350 DRW XL', body: 'Pickup' },
  { ...base, token: 'ram', title: '2022 Ram 1500 TRX', body: 'Pickup' },
] as unknown as ScopedVehicle[];
describe('Hiline towing pivot', () => {
  it('towing 10,000 lb then asking for trucks still returns pickups to verify', () => {
    const f = shoppingFiltersFromMessages([{ role: 'customer', body: 'I need to tow 10,000 pounds' }, { role: 'customer', body: 'do you have trucks?' }]);
    expect(f.towRequired).toBe(true);
    expect(filterShoppingInventory(lot, 'h', f).map(v => v.token).sort()).toEqual(['f350', 'ram']);
  });
  it('M2 is a mismatch for 10,000 lb; F-350 needs verification', () => {
    const n = { body: null, towLbs: 10000, towItem: null, minSeats: null };
    expect(vehicleFit({ title: '2019 BMW M2', body: 'Coupe' }, n)).toBe('mismatch');
    expect(vehicleFit({ title: '2019 Ford F-350', body: 'Pickup' }, n)).toBe('verify');
  });
  it('store counts report trucks even when filters empty the list', () => {
    expect(storeBodyCounts(lot, 'h')['truck']).toBe(2);
  });
});
