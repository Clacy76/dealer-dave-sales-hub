import { describe, it, expect } from 'vitest';
import { emptyAuction, maxBidWorksheet, money } from './auction';
const full = { ...emptyAuction(), targetRetail: '24,500', buyerFee: '450', otherFees: '75', transport: '300', recon: '1,200', desiredGross: '2500' };
describe('max-bid worksheet', () => {
  it('subtracts only dealer-entered costs from target retail', () => {
    const w = maxBidWorksheet(full);
    expect(w.ok && w.maxBid).toBe(24500 - 450 - 75 - 300 - 1200 - 2500);
  });
  it('refuses to produce a number when any cost is blank (blank is not zero)', () => {
    const w = maxBidWorksheet({ ...full, recon: '' });
    expect(w.ok).toBe(false);
    expect(!w.ok && w.missing).toContain('Estimated recon');
  });
  it('uses average of dealer comps only when target retail is blank', () => {
    const w = maxBidWorksheet({ ...full, targetRetail: '', comps: [{ source: 'A', price: '20000', mileage: '', note: '' }, { source: 'B', price: '22000', mileage: '', note: '' }] });
    expect(w.ok && w.retailFrom).toBe('comps');
    expect(w.ok && w.retailBasis).toBe(21000);
  });
  it('needs a retail basis', () => {
    expect(maxBidWorksheet({ ...full, targetRetail: '' }).ok).toBe(false);
    expect(money('abc')).toBeNull();
  });
});

import { auctionDaveContext, auctionFallback } from './auction';
describe('auction Dave context', () => {
  const base = { vin: '1HGCM82633A004352', vehicle: { vin: '1HGCM82633A004352', year: '2003', make: 'Honda', model: 'Accord', vinDecoded: true }, notes: 'light scratch', assessment: null };
  it('always flags missing valuation, history and mechanical data', () => {
    const c = auctionDaveContext({ ...base, auction: emptyAuction() });
    expect(c.unknowns.join(' ')).toMatch(/valuation/); expect(c.unknowns.join(' ')).toMatch(/history/); expect(c.unknowns.join(' ')).toMatch(/Photo inspection not run/);
    expect(c.vinConfirmed).toBe(true);
  });
  it('unconfirmed VIN is listed as unknown', () => {
    expect(auctionDaveContext({ ...base, vehicle: { make: 'Honda' }, auction: null }).unknowns[0]).toMatch(/VIN not confirmed/);
  });
  it('fallback uses only worksheet math', () => {
    const a = { ...emptyAuction(), targetRetail: '20000', buyerFee: '500', otherFees: '0', transport: '300', recon: '1200', desiredGross: '2000' };
    const t = auctionFallback(auctionDaveContext({ ...base, auction: a }));
    expect(t).toContain('$16,000'); expect(t).not.toMatch(/\$\d+.*\$\d+.*\$\d+/);
  });
});
