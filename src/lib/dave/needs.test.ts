import { describe, expect, it } from 'vitest';
import { needsFromMessages, needsContext, updateNeeds, vehicleFit, emptyNeeds, NEEDS_RULES } from './needs';
import { filterShoppingInventory, shoppingFiltersFromMessage, emptyShoppingFilters, type ScopedVehicle } from './shopping';
import { guardReply } from './vehicle-chat-guard';
import { daveSalesPrompt } from './sales-brain';

const row = (token: string, title: string, body: string | null, dealerId = 'd1'): ScopedVehicle => ({ token, title, body, dealerId, vin: null, stock: null, price: 30000, mileage: 1, seats: null, photo: null, lastSeen: null, status: 'available', missing: null, publicVisible: true });
const lot = [row('a', '2017 Buick Regal GS', 'Sedan'), row('b', '2019 Ford F-150 XLT', 'Pickup'), row('c', '2020 Ram 2500 Big Horn', null), row('x', '2021 Chevrolet Silverado 1500', 'Pickup', 'other-dealer')];
const regal = { title: '2017 Buick Regal GS', body: 'Sedan' };
const truckTurn = [{ role: 'customer', body: 'Tell me about this Regal' }, { role: 'dave', body: 'Great car.' }, { role: 'customer', body: 'I want a truck and I need to tow 10,000 pounds' }];
const filtersOf = (msgs: { role: string; body: string }[]) => msgs.filter(m => m.role === 'customer').reduce((f, m) => shoppingFiltersFromMessage(m.body, f), emptyShoppingFilters);

describe('Regal -> truck / 10,000 lbs', () => {
  it('captures truck and 10,000 lb towing and marks the scanned Regal a mismatch', () => {
    const n = needsFromMessages(truckTurn);
    expect(n).toMatchObject({ body: 'truck', towLbs: 10000 });
    expect(vehicleFit(regal, n)).toBe('mismatch');
  });
  it('drops the regal keyword but never presents unverified towing as a confirmed hard match', () => {
    expect(filtersOf(truckTurn)).toMatchObject({text:'',body:'truck',towRequired:true});
    expect(filterShoppingInventory(lot, 'd1', filtersOf(truckTurn)).map(v => v.token).sort()).toEqual(['b', 'c']); // pickups shown as towing-to-verify, never an empty "no trucks" list
    const r = filterShoppingInventory(lot, 'd1', {...filtersOf(truckTurn),towRequired:false}).map(v => v.token);
    expect(r.sort()).toEqual(['b', 'c']); // Explicitly unverified possibilities remain separate from matches.
  });
  it('trucks are "verify", never verified fits for towing', () => {
    const ctx = needsContext(needsFromMessages(truckTurn), regal, lot.slice(0, 3), true);
    expect(ctx.activeVehicleFit).toBe('mismatch');
    expect(ctx.candidates).toEqual([{ title: '2019 Ford F-150 XLT', fit: 'verify' }, { title: '2020 Ram 2500 Big Horn', fit: 'verify' }]);
  });
  it('blocks towing promises from model/trim generalizations', () => {
    expect(guardReply('The F-150 can tow 10,000 pounds easily.', { price: null, msrp: null, mileage: null })).toMatch(/can't promise a towing number/);
    expect(guardReply('The F-150 could be a fit; towing depends on the exact configuration. What are you towing?', { price: null, msrp: null, mileage: null })).toMatch(/What are you towing/);
  });
});

describe('multi-turn retention and revisions', () => {
  it('keeps truck/towing after unrelated turns', () => {
    const n = needsFromMessages([...truckTurn, { role: 'customer', body: 'What colors do you have?' }, { role: 'customer', body: 'Under 60k miles please' }]);
    expect(n).toMatchObject({ body: 'truck', towLbs: 10000 });
    expect(filtersOf([...truckTurn, { role: 'customer', body: 'What colors do you have?' }]).body).toBe('truck');
  });
  it('allows explicit revisions', () => {
    let n = needsFromMessages(truckTurn);
    n = updateNeeds('Actually it only weighs 7,500 lbs to tow', n);
    expect(n.towLbs).toBe(7500);
    n = updateNeeds("I don't need to tow anymore, an SUV is fine", n);
    expect(n).toMatchObject({ body: 'suv', towLbs: null });
    expect(vehicleFit({ title: '2020 Dodge Durango GT', body: 'SUV' }, n)).toBe('fits');
  });
});

describe('no qualifying inventory / failed lookup', () => {
  it('returns no candidates when the lot has no trucks', () => {
    const ctx = needsContext(needsFromMessages(truckTurn), regal, [regal], true);
    expect(ctx.candidates).toEqual([]);
    expect(ctx.inventoryLookup).toBe('succeeded');
  });
  it('never offers candidates when the lookup failed', () => {
    const ctx = needsContext(needsFromMessages(truckTurn), regal, lot, false);
    expect(ctx).toMatchObject({ inventoryLookup: 'failed', candidates: [] });
  });
});

describe('text/voice parity', () => {
  it('one shared prompt carries the needs rules for text and voice', () => {
    expect(daveSalesPrompt('Hiline', 'auto')).toContain(NEEDS_RULES);
    expect(NEEDS_RULES).toMatch(/never say a handoff or request already happened/);
    expect(NEEDS_RULES).toMatch(/never promise any towing/);
  });
  it('empty needs never disqualify the scanned car', () => {
    expect(needsContext(emptyNeeds, regal, [], true).activeVehicleFit).toBeNull();
  });
});

describe('launch rule: 10,000 lb truck towing', () => {
  const n = updateNeeds('I need a truck that can tow 10,000 lbs');
  it('extracts 10,000 lb', () => expect(n.towLbs).toBe(10000));
  it('never offers a Buick Regal', () => {
    expect(vehicleFit({ title: '2018 Buick Regal Sportback', body: 'sedan' }, n)).toBe('mismatch');
    const ctx = needsContext(n, { title: '2018 Buick Regal', body: 'sedan' }, [{ title: '2018 Buick Regal', body: 'sedan' }, { title: '2021 Ford F-250 XLT', body: 'truck' }], true);
    expect(ctx.activeVehicleFit).toBe('mismatch');
    expect(ctx.candidates.map(c => c.title)).toEqual(['2021 Ford F-250 XLT']);
  });
  it('a truck is only a verify-possibility, never a confirmed fit', () => expect(vehicleFit({ title: '2021 Ford F-250', body: 'truck' }, n)).toBe('verify'));
  it('mid-size SUVs are excluded above 9,000 lb', () => expect(vehicleFit({ title: '2022 Dodge Durango', body: 'suv' }, n)).toBe('mismatch'));
  it('no candidates when inventory lookup failed', () => expect(needsContext(n, null, [{ title: 'F-250', body: 'truck' }], false).candidates).toEqual([]));
});
