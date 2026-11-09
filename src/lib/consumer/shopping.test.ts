import { describe, expect, it } from 'vitest';
import { decodeSpecs, emptyCar, groundedReply, readShopping, scanInput, stickerFields, storageKey, validVin } from './shopping';

describe('consumer parsing and privacy boundaries', () => {
  it('accepts normalized 17-character VINs and rejects ambiguous letters', () => {
    expect(validVin('1HGCM82633A004352')).toBe(true);
    expect(validVin(' 1hgcm82633a004352 ')).toBe(true);
    for (const bad of ['1HGCM82633A00435I', '1HGCM82633A00435O', '1HGCM82633A00435Q', '123']) expect(validVin(bad)).toBe(false);
  });
  it('distinguishes VIN scans from source-only QR URLs', () => {
    expect(scanInput('https://dealer.example/vehicle')).toEqual({ kind: 'url', value: 'https://dealer.example/vehicle' });
    expect(scanInput('VIN: 1HGCM82633A004352')).toEqual({ kind: 'vin', value: '1HGCM82633A004352' });
  });
  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'http://localhost/x', 'http://127.0.0.1', 'http://[::1]', 'http://2130706433', 'http://10.0.0.1', 'https://service.internal', 'https://user:pass@dealer.example'])('rejects unsafe URL %s', value => {
    expect(() => scanInput(value)).toThrow();
  });
  it('separates guest and every signed-in device store', () => {
    expect(storageKey(null)).not.toBe(storageKey('owner-a'));
    expect(storageKey('owner-a')).not.toBe(storageKey('owner-b'));
    const stores = new Map([[storageKey('owner-a'), JSON.stringify({ cars: [{ ...emptyCar(), id: 'car-a', make: 'Honda', confirmed: true }], preferences: 'blue' })]]);
    expect(readShopping(stores.get(storageKey('owner-b')) ?? null).cars).toEqual([]);
    expect(readShopping(stores.get(storageKey('owner-a')) ?? null).cars[0]?.id).toBe('car-a');
  });
  it('fails closed on corrupt or oversized persisted data', () => {
    expect(readShopping('{broken')).toEqual({ cars: [], preferences: '' });
    expect(readShopping(JSON.stringify({ cars: [{ id: 'malformed' }], preferences: '' })).cars).toEqual([]);
    expect(readShopping(JSON.stringify({ cars: Array.from({ length: 51 }, emptyCar), preferences: '' })).cars).toEqual([]);
  });
  it('VIN specs never claim installed options or prices', () => {
    const car = decodeSpecs([{ Variable: 'Make', Value: 'HONDA' }, { Variable: 'Model', Value: 'Accord' }], '1HGCM82633A004352');
    expect(car.make).toBe('HONDA'); expect(car.model).toBe('Accord');
    expect(car.options).toBe(''); expect(car.price).toBe(''); expect(car.msrp).toBe('');
    expect(car.confirmed).toBe(false); expect(car.source).toBe('vin');
  });
  it('preserves partial VIN lookup warnings and unknown fields', () => {
    const car = decodeSpecs([{ Variable: 'Error Code', Value: '5' }, { Variable: 'Error Text', Value: 'Incomplete VIN' }], '1HGCM82633A004352');
    expect(car.make).toBe(''); expect(car.warnings).toContain('Incomplete VIN');
  });
  it('preserves unreadable extraction as null and rejects malformed extraction', () => {
    const fields = { vin: null, year: null, make: 'Honda', model: null, trim: null, msrp: null, price: null, addendum: null, options: null, warnings: ['VIN unreadable'] };
    expect(stickerFields(`\`\`\`json\n${JSON.stringify(fields)}\n\`\`\``)).toEqual(fields);
    expect(() => stickerFields('{bad json')).toThrow();
    expect(() => stickerFields(JSON.stringify({ ...fields, msrp: 25000 }))).toThrow();
  });
  it('ignores unconfirmed vehicle facts', () => {
    expect(groundedReply([{ ...emptyCar(), price: '999', confirmed: false }], 'price', '')).not.toContain('999');
  });
  it('keeps confirmed MSRP, dealer price and addendum separate', () => {
    const reply = groundedReply([{ ...emptyCar(), confirmed: true, msrp: '30000', price: '31000', addendum: '1000' }], 'compare', '');
    expect(reply).toContain('MSRP 30000; dealer asking price 31000; addendum 1000');
    expect(reply).toContain('Condition, inspection and availability remain unverified');
  });
  it('never assigns approvals or APR from shopper context', () => {
    expect(groundedReply([{ ...emptyCar(), confirmed: true }], 'am I approved?', '')).toContain('cannot approve');
  });
});