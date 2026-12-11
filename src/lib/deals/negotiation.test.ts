import { describe, it, expect } from "vitest";
import { discountDecision, discountReply, parseDiscountRequest, publicRateOptions, ratesForBand } from "./negotiation";
import type { Program } from "./programs";

const limits = { maxDiscountPct: 5, escalationRoles: ["sales_manager", "finance_manager", "general_sales_manager"] };

describe("D.A.I.V.E. discount authority", () => {
  it("a request within the dealer percentage stays with Dave", () => {
    const d = discountDecision(30000, parseDiscountRequest("Can you do $28,800?")!, limits);
    expect(d).toEqual({ outcome: "within", price: 28800, pct: 4 });
  });
  it("a request beyond the percentage escalates to sales manager, finance manager or GSM", () => {
    const d = discountDecision(30000, parseDiscountRequest("would you take 27k")!, limits);
    expect(d.outcome).toBe("beyond");
    expect(discountReply(d, 30000, "2024 Atlas", limits)).toMatch(/sales manager, finance manager or GSM/);
  });
  it("percent-off requests use the same ceiling", () => {
    expect(discountDecision(20000, parseDiscountRequest("10% off?")!, limits).outcome).toBe("beyond");
    expect(discountDecision(20000, parseDiscountRequest("5% off?")!, limits).outcome).toBe("within");
  });
  it("with no authority set, every specific number escalates", () => {
    expect(discountDecision(30000, { kind: "price", price: 29900 }, { maxDiscountPct: 0, escalationRoles: [] }).outcome).toBe("beyond");
  });
  it("a vague discount ask never reveals the ceiling", () => {
    const d = discountDecision(30000, parseDiscountRequest("what's your best price")!, limits);
    expect(d.outcome).toBe("needs_number");
    expect(discountReply(d, 30000, "car", limits)).not.toMatch(/5|%/);
  });
});

const prog = (o: Partial<Program>): Program => ({ id: "p", kind: "special_rate", title: "VW special", details: null, amount: null, apr_pct: 2.9, term_min: 36, term_max: 60, vehicle_condition: "any", applies_to: null, starts_on: null, ends_on: null, fine_print: null, active: true, min_credit_score: 700, ...o });

describe("dealer special rates for shoppers", () => {
  it("a 700+ special shows for a 720+ shopper and hides for below 660", () => {
    const opts = publicRateOptions([prog({})], new Date("2026-12-11"));
    expect(ratesForBand(opts, "720+")).toHaveLength(1);
    expect(ratesForBand(opts, "600–659")).toHaveLength(0);
  });
  it("expired or switched-off rates are never offered", () => {
    expect(publicRateOptions([prog({ active: false }), prog({ ends_on: "2026-01-01" })], new Date("2026-12-11"))).toHaveLength(0);
  });
});
