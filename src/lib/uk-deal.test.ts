import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ukCash, ukHp, ukPcp, ukPch, formatGbp, UK_NO_PCH_QUOTE, type UkDealInput } from './uk-deal';
import { monthlyPayment } from './deals/math';

const deal = (over: Partial<UkDealInput> = {}): UkDealInput => ({ price: 10000, deposit: null, partExValuation: null, settlement: null, fees: [], termMonths: 60, annualRatePct: 6, balloon: null, ...over });
/** Independent check: walk the balance month by month in pounds and return what is left. */
function balanceAfter(financed: number, monthly: number, ratePct: number, months: number) {
  let balance = financed;
  for (let m = 0; m < months; m++) balance = balance * (1 + ratePct / 1200) - monthly;
  return balance;
}

describe('UK preview calculator', () => {
  it('cash: applies deposit, positive equity and fees with no finance charge', () => {
    const r = ukCash(deal({ price: 20000, deposit: 2000, partExValuation: 5000, settlement: 1500, fees: [{ label: 'Delivery', amount: 250, financed: false }] }));
    expect(r.errors).toEqual([]);
    expect(r.base?.netEquity).toBe(350000);
    expect(r.balanceDue).toBe(1475000);
    expect(r.totalPayable).toBe(2025000);
    expect(formatGbp(r.balanceDue!)).toBe('£14,750.00');
  });
  it('cash: negative equity is added to the balance and shown separately', () => {
    const r = ukCash(deal({ price: 20000, partExValuation: 3000, settlement: 5000 }));
    expect(r.base?.netEquity).toBe(-200000);
    expect(r.balanceDue).toBe(2200000);
    expect(r.totalPayable).toBe(2200000);
  });
  it('HP: matches the standard benchmark (£10,000, 6%, 60 months = £193.33) and stays consistent', () => {
    const r = ukHp(deal());
    expect(r.amountFinanced).toBe(1000000);
    expect(r.estimate?.monthly).toBe(19333);
    expect(r.estimate?.totalRepayment).toBe(19333 * 60);
    expect(r.estimate?.financeCharge).toBe(19333 * 60 - 1000000);
    expect(Math.abs(balanceAfter(10000, 193.33, 6, 60))).toBeLessThan(0.5);
  });
  it('HP: amount financed = price + financed fees - deposit - net equity, with totals including deposit and positive equity', () => {
    const r = ukHp(deal({ price: 18000, deposit: 1000, partExValuation: 4000, settlement: 1000, termMonths: 48, annualRatePct: 7.9, fees: [{ label: 'Admin', amount: 199, financed: true }, { label: 'Delivery', amount: 100, financed: false }] }));
    expect(r.amountFinanced).toBe(1800000 + 19900 - 100000 - 300000);
    const e = r.estimate!;
    expect(e.totalPayable).toBe(100000 + 10000 + 300000 + e.totalRepayment);
    expect(e.financeCharge).toBe(e.totalRepayment - r.amountFinanced!);
  });
  it('HP: negative equity raises the amount financed', () => {
    const r = ukHp(deal({ partExValuation: 2000, settlement: 3500 }));
    expect(r.base?.netEquity).toBe(-150000);
    expect(r.amountFinanced).toBe(1150000);
    expect(r.estimate!.totalPayable).toBe(r.estimate!.totalRepayment);
  });
  it('HP: a zero rate is accepted and repays exactly the amount financed', () => {
    const r = ukHp(deal({ annualRatePct: 0, termMonths: 36 }));
    expect(r.estimate).toMatchObject({ monthly: 27778, finalRegularPayment: 27770, totalRepayment: 1000000, financeCharge: 0 });
    expect(27778 * 35 + 27770).toBe(1000000);
  });
  it('PCP: matches an independent benchmark and separates return from keep', () => {
    const r = ukPcp(deal({ price: 20000, termMonths: 48, balloon: 8000 }));
    const e = r.estimate!;
    expect(e.monthly).toBe(32182);
    expect(Math.abs(balanceAfter(20000, 321.82, 6, 48) - 8000)).toBeLessThan(0.5);
    expect(e.totalIfReturned).toBe(32182 * 48);
    expect(e.totalIfKept).toBe(e.totalIfReturned + 800000);
    expect(e.financeCharge).toBe(32182 * 48 + 800000 - 2000000);
  });
  it('PCP: zero rate spreads the amount financed less the final payment', () => {
    const e = ukPcp(deal({ price: 20000, termMonths: 48, annualRatePct: 0, balloon: 8000 })).estimate!;
    expect(e).toMatchObject({ monthly: 25000, totalRegular: 1200000, financeCharge: 0, totalIfKept: 2000000 });
  });
  it('PCP: needs an entered final payment and rejects an impossible one', () => {
    expect(ukPcp(deal()).errors.join(' ')).toMatch(/None is assumed/);
    expect(ukPcp(deal({ balloon: 10000.01 })).errors).toContain('The optional final payment cannot be more than the amount financed.');
    expect(ukPcp(deal({ balloon: 10000, annualRatePct: 0 })).estimate).toBeNull();
    expect(ukPcp(deal({ balloon: -1 })).errors.join(' ')).toMatch(/cannot be negative/);
  });
  it('never assumes a rate: empty rate gives the amount financed but no payment', () => {
    const r = ukHp(deal({ annualRatePct: null }));
    expect(r.estimate).toBeNull();
    expect(r.amountFinanced).toBe(1000000);
    expect(r.errors.join(' ')).toMatch(/No rate is assumed/);
  });
  it('explains invalid input instead of clamping it', () => {
    expect(ukHp(deal({ price: null })).errors).toContain('Enter the vehicle price.');
    expect(ukHp(deal({ price: 0 })).errors).toContain('The vehicle price must be more than zero.');
    expect(ukHp(deal({ price: Number.NaN })).errors).toContain('The vehicle price must be a number.');
    expect(ukHp(deal({ deposit: -5 })).errors).toContain('The cash deposit cannot be negative.');
    expect(ukHp(deal({ price: 10_000_001 })).errors.join(' ')).toMatch(/too large/);
    expect(ukHp(deal({ price: 9999.999 })).errors.join(' ')).toMatch(/whole pence/);
    expect(ukHp(deal({ deposit: 12000 })).errors.join(' ')).toMatch(/Reduce the deposit/);
    expect(ukCash(deal({ deposit: 9000, partExValuation: 2000 })).balanceDue).toBeNull();
    expect(ukHp(deal({ deposit: 10000 })).errors.join(' ')).toMatch(/nothing left to finance/);
    expect(ukHp(deal({ termMonths: 0 })).errors.join(' ')).toMatch(/between 6 and 84/);
    expect(ukHp(deal({ termMonths: 36.5 })).errors).toContain('The term must be a whole number of months.');
    expect(ukHp(deal({ termMonths: null })).errors).toContain('Enter a term in months.');
    expect(ukHp(deal({ annualRatePct: -1 })).errors.join(' ')).toMatch(/cannot be negative/);
    expect(ukHp(deal({ annualRatePct: 101 })).errors.join(' ')).toMatch(/too high/);
    expect(ukHp(deal({ annualRatePct: Number.POSITIVE_INFINITY })).estimate).toBeNull();
    expect(ukHp(deal({ fees: [{ label: 'Admin', amount: null, financed: true }] })).errors).toContain('Enter an amount for Admin, or remove it.');
    for (const bad of [deal({ termMonths: 0 }), deal({ price: 0 }), deal({ annualRatePct: 0, price: 0.01, termMonths: 84 })]) {
      const e = ukHp(bad).estimate;
      expect(e === null || Number.isFinite(e.monthly)).toBe(true);
    }
  });
  it('PCH is never calculated: no quote in the preview', () => {
    expect(ukPch(null)).toEqual({ available: false, message: UK_NO_PCH_QUOTE });
    expect(UK_NO_PCH_QUOTE).toBe('No verified PCH quote available');
  });
  it('is isolated from the US calculator, which is unchanged', () => {
    expect(readFileSync('src/lib/uk-deal.ts', 'utf8')).not.toMatch(/from ['"]/);
    expect(monthlyPayment(10000, 6, 60)).toBe(193.33);
  });
});
