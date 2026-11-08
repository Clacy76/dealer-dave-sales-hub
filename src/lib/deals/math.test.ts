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

import { applyScenario, leaseReady, paymentMatrix } from "./math";
describe("deal desk refinements", () => {
  it("precise amortization: $35,000 at 7.49% for 72 months is $606.08", () => {
    expect(monthlyPayment(35000, 7.49, 72)).toBe(606.08);
  });
  it("precise amortization: $18,500 at 3.9% for 36 months is $545.39", () => {
    expect(monthlyPayment(18500, 3.9, 36)).toBe(545.39);
  });
  it("warranty and GAP add to the balance financed but are untaxed by default", () => {
    const r = calculatePencil({ ...base, taxRatePct: 8, warranty: 2000, gap: 800 });
    expect(r.salesTax).toBe(2400);
    expect(r.amountFinanced).toBe(35200);
  });
  it("configured fee rules: taxable rule is taxed, non-taxable is not", () => {
    const r = calculatePencil({ ...base, taxRatePct: 10, extraFees: [{ name: "Dealer prep", amount: 500, taxable: true }, { name: "Tire fee", amount: 20, taxable: false }] });
    expect(r.salesTax).toBe(3050);
    expect(r.fees).toBe(520);
  });
  it("cash deal: no payment, cash due is total less rebate and trade equity", () => {
    const r = calculatePencil({ ...base, dealType: "cash", taxRatePct: 5, rebate: 1000, trades: [{ allowance: 6000, payoff: 1000 }] });
    expect(r.monthlyPayment).toBe(0);
    expect(r.cashDue).toBe(30000 + 1200 - 1000 - 5000);
  });
  it("lease blocked without a verified residual, money factor and source", () => {
    expect(leaseReady({ ...base, msrp: 30000, residualPct: 60, moneyFactor: 0.00125 })).toBe(false);
    expect(validatePencil({ ...base, dealType: "lease" })).toContain("Lease needs MSRP, residual %, money factor and the program source they came from.");
  });
  it("lease payment: $30k cap, 60% residual, MF .00125, 36 mo is $393.33", () => {
    const r = calculatePencil({ ...base, dealType: "lease", termMonths: 36, msrp: 30000, residualPct: 60, moneyFactor: 0.00125, leaseSource: "Test rate sheet" });
    expect(r.lease?.residual).toBe(18000);
    expect(r.monthlyPayment).toBe(393.33);
  });
  it("matrix and scenarios only change term, down and APR", () => {
    const m = paymentMatrix({ ...base }, [0, 5], [60, 72]);
    expect(m[0]!.payments[0]).toBe(500);
    const s = applyScenario({ ...base, sellingPrice: 31000 }, { label: "x", termMonths: 84, cashDown: 3000 });
    expect(s.sellingPrice).toBe(31000); expect(s.termMonths).toBe(84); expect(s.cashDown).toBe(3000);
  });
});
