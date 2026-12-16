import { beforeEach, describe, expect, it, vi } from 'vitest';
import { websiteEmbed, HILINE_EMBED_DEALER } from './website-embed';
import { BROWSE_COPY } from './website-chat-i18n';

const store = vi.hoisted(() => ({ storeInventory: vi.fn() }));
vi.mock('./shopping.server', () => store);
import { publicStoreInventory } from './website-embed.server';

const hiline = websiteEmbed('hiline')!;
const car = { token: 'a'.repeat(16), title: '2021 Lexus RX 350', vin: '2T2HZMDA0MC000001', stock: 'H100', price: 31995, mileage: 40210, seats: 5, body: 'SUV', photo: 'https://photos.test/approved.jpg',
  // fields the verified chat uses internally; none may reach a signed-out visitor
  daysInStock: 97, color: 'White', features: ['AWD'], towingVerified: false, lastSeen: '2026-11-19T08:51:13Z', dealerId: HILINE_EMBED_DEALER, status: 'available', missing: null, publicVisible: true };
const result = (active: unknown = null) => ({ ctx: {}, rates: [{ id: 'r', apr: 3.9 }], vehicles: [car], active, total: 236, complete: true, liveVerified: false, preferences: {}, storeCounts: {}, agingThresholdDays: 60, timezone: 'x', feedSuccess: null });
const input = { offset: 0, selected: null, filters: { text: '', body: '', maxPrice: null, sort: 'recommended' as const } };
beforeEach(() => { store.storeInventory.mockReset(); });

describe('public website inventory browse', () => {
  it('reads only the reviewed embed’s own store, whatever the request holds', async () => {
    store.storeInventory.mockResolvedValue(result());
    await publicStoreInventory(hiline, 48, { ...input, filters: { ...input.filters, text: 'other-dealer-id 11111111-1111-1111-1111-111111111111' } });
    const [scope] = store.storeInventory.mock.calls[0] ?? [];
    expect(scope).toMatchObject({ dealerId: HILINE_EMBED_DEALER, originalToken: null, signChatId: null, test: false });
  });
  it('returns customer-facing fields only: no stock age, rates, feed times or store configuration', async () => {
    store.storeInventory.mockResolvedValue(result(car));
    const r = await publicStoreInventory(hiline, 48, input);
    expect(Object.keys(r).sort()).toEqual(['complete', 'featured', 'liveVerified', 'total', 'vehicles']);
    const fields = ['body', 'lastSeen', 'mileage', 'photo', 'price', 'seats', 'stock', 'title', 'token', 'vin'];
    expect(Object.keys(r.vehicles[0] ?? {}).sort()).toEqual(fields);
    expect(Object.keys(r.featured ?? {}).sort()).toEqual(fields);
    expect(r.vehicles[0]?.lastSeen).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/daysInStock|97|AWD|apr|agingThreshold/);
  });
  it('does not feature a car the store scope refuses (sold, hidden or another store’s) and still lists the store', async () => {
    store.storeInventory.mockRejectedValueOnce(new Error('Choose an available vehicle from this dealership')).mockResolvedValueOnce(result());
    const r = await publicStoreInventory(hiline, 48, { ...input, selected: 'b'.repeat(16) });
    expect(store.storeInventory.mock.calls.map(c => c[2])).toEqual(['b'.repeat(16), null]);
    expect(r.featured).toBeNull();
    expect(r.vehicles).toHaveLength(1);
  });
  it('pages with the requested offset and passes no seat, mileage or internal sort filters', async () => {
    store.storeInventory.mockResolvedValue(result());
    await publicStoreInventory(hiline, 48, { ...input, offset: 24, filters: { text: 'lexus', body: 'SUV', maxPrice: 40000, sort: 'price_asc' } });
    expect(store.storeInventory.mock.calls[0]).toEqual([expect.anything(), { text: 'lexus', minSeats: null, body: 'SUV', maxPrice: 40000, maxMileage: null, sort: 'price_asc' }, null, 24]);
  });
  it('fails without a fallback when the store’s inventory cannot be read', async () => {
    store.storeInventory.mockRejectedValue(new Error('Inventory could not be refreshed'));
    await expect(publicStoreInventory(hiline, 48, input)).rejects.toThrow();
  });
  it('has the same browse wording keys in English and Spanish', () => {
    expect(Object.keys(BROWSE_COPY.es).sort()).toEqual(Object.keys(BROWSE_COPY.en).sort());
    expect(Object.keys(BROWSE_COPY.es.bodies).sort()).toEqual(Object.keys(BROWSE_COPY.en.bodies).sort());
  });
});
