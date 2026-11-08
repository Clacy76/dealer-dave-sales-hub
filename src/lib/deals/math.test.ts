import { describe, it, expect } from "vitest";
import { calculatePencil, monthlyPayment, validatePencil, termComparison, type PencilInputs } from "./math";

const base: PencilInputs = { sellingPrice: 30000, accessories: 0, docFee: 0, titleRegFee: 0, otherFees: 0, docFeeTaxable: true,
  taxRatePct: 0, tradeReducesTax: true, rebate: 0, rebateReducesTax: false, cashDown: 0, trades: [], termMonths: 60, aprPct: 0 };

describe("deal math", () => {
  it("standard amortized payment: $25,000 at 6% for 60 months is $483.32", () => {
    expect(monthlyPayment(25000, 6, 60)).toBe(483.32);
  });
  it("0% APR divides evenly", () => {
    expect(monthlyPayment(24000, 0, 48)).toBe(500);
  });
  it("tax applies after trade credit when the jurisdiction allows it", () => {
    const r = calculatePencil({ ...base, taxRatePct: 8.25, trades: [{ allowance: 10000, payoff: 0 }] });
    expect(r.taxableAmount).toBe(20000);
    expect(r.salesTax).toBe(1650);
  });
  it("tax applies to full price when trade credit is not allowed", () => {
    const r = calculatePencil({ ...base, taxRatePct: 8.25, tradeReducesTax: false, trades: [{ allowance: 10000, payoff: 0 }] });
    expect(r.salesTax).toBe(2475);
  });
  it("negative equity is added to the amount financed", () => {
    const r = calculatePencil({ ...base, trades: [{ allowance: 8000, payoff: 11000 }] });
    expect(r.tradeEquity).toBe(-3000);
    expect(r.amountFinanced).toBe(33000);
  });
  it("full worked example with fees, rebate, down and positive equity", () => {
    const r = calculatePencil({ ...base, accessories: 995, docFee: 150, titleRegFee: 85, taxRatePct: 6.25,
      rebate: 1000, cashDown: 2000, trades: [{ allowance: 12000, payoff: 7000 }], termMonths: 72, aprPct: 5.9 });
    // taxable = 30000 + 995 + 150 - 12000 = 19145 ; tax = 1196.56
    expect(r.salesTax).toBe(1196.56);
    expect(r.totalPrice).toBe(32426.56);
    expect(r.amountFinanced).toBe(24426.56);
    expect(r.monthlyPayment).toBe(monthlyPayment(24426.56, 5.9, 72));
    expect(r.financeCharge).toBeGreaterThan(0);
  });
  it("never finances a negative amount", () => {
    expect(calculatePencil({ ...base, cashDown: 40000 }).amountFinanced).toBe(0);
  });
  it("rejects impossible inputs", () => {
    expect(validatePencil({ ...base, sellingPrice: 0, termMonths: 120, aprPct: 50 })).toHaveLength(3);
  });
  it("longer terms lower the payment", () => {
    const t = termComparison({ ...base, aprPct: 7 });
    expect(t[0]!.monthlyPayment).toBeGreaterThan(t[4]!.monthlyPayment);
  });
});
