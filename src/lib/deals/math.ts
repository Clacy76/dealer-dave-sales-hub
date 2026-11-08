// Pure deal-desk math. Estimates only: taxes and fees vary by jurisdiction and must be confirmed by the dealership.
export type TradeInput = { allowance: number; payoff: number };
export type FeeItem = { name: string; amount: number; taxable: boolean };
export type DealType = "finance" | "cash" | "lease";
export type PencilInputs = {
  dealType?: DealType;
  sellingPrice: number;
  accessories: number;        // dealer-added accessories
  warranty?: number;          // service contract
  gap?: number;               // GAP
  productsTaxable?: boolean;  // warranty/GAP taxed in this jurisdiction
  docFee: number;
  titleRegFee: number;        // TTL government fees, not taxed
  otherFees: number;
  extraFees?: FeeItem[];      // dealer-configured fee rules
  docFeeTaxable: boolean;
  taxRatePct: number;
  tradeReducesTax: boolean;
  rebate: number;
  rebateReducesTax: boolean;
  cashDown: number;
  trades: TradeInput[];
  termMonths: number;
  aprPct: number;
  // Lease: only allowed when all three come from a verified program source.
  msrp?: number;
  residualPct?: number;
  moneyFactor?: number;
  leaseSource?: string;
};
export type PencilResults = {
  tradeAllowance: number; tradePayoff: number; tradeEquity: number;
  taxableAmount: number; salesTax: number; fees: number; products: number;
  totalPrice: number; amountFinanced: number; monthlyPayment: number;
  totalOfPayments: number; financeCharge: number; cashDue: number;
  lease?: { capCost: number; residual: number; depreciation: number; rent: number; basePayment: number; monthlyTax: number } | undefined;
};

export const DEAL_DISCLAIMER =
  "Estimate only. Tax, title, registration and fee rules vary by state, county and city. Confirm figures with your dealership's jurisdiction before presenting to a customer. Not a credit approval or financing offer.";

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const nn = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

export function monthlyPayment(principal: number, aprPct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = aprPct / 100 / 12;
  if (r === 0) return r2(principal / months);
  return r2((principal * r) / (1 - Math.pow(1 + r, -months)));
}

export function leaseReady(i: PencilInputs): boolean {
  return nn(i.msrp) > 0 && nn(i.residualPct) > 0 && (i.residualPct ?? 0) < 100 && nn(i.moneyFactor) > 0 && (i.moneyFactor ?? 0) < 0.01 && !!i.leaseSource?.trim();
}

export function validatePencil(i: PencilInputs): string[] {
  const e: string[] = [];
  const type = i.dealType ?? "finance";
  if (!(i.sellingPrice > 0)) e.push("Selling price is required.");
  if (i.taxRatePct < 0 || i.taxRatePct > 20) e.push("Tax rate must be between 0% and 20%.");
  if (type !== "cash" && (!Number.isInteger(i.termMonths) || i.termMonths < 1 || i.termMonths > 96)) e.push("Term must be 1–96 months.");
  if (type === "finance" && (i.aprPct < 0 || i.aprPct > 36)) e.push("APR must be between 0% and 36%.");
  if (type === "lease" && !leaseReady(i)) e.push("Lease needs MSRP, residual %, money factor and the program source they came from.");
  const amounts = [i.accessories, i.warranty ?? 0, i.gap ?? 0, i.docFee, i.titleRegFee, i.otherFees, i.rebate, i.cashDown, ...(i.extraFees ?? []).map((f) => f.amount)];
  if (amounts.some((v) => v < 0)) e.push("Amounts cannot be negative.");
  if (i.trades.some((t) => t.allowance < 0 || t.payoff < 0)) e.push("Trade amounts cannot be negative.");
  return e;
}

export function calculatePencil(i: PencilInputs): PencilResults {
  const type = i.dealType ?? "finance";
  const tradeAllowance = r2(i.trades.reduce((s, t) => s + nn(t.allowance), 0));
  const tradePayoff = r2(i.trades.reduce((s, t) => s + nn(t.payoff), 0));
  const tradeEquity = r2(tradeAllowance - tradePayoff);
  const extra = i.extraFees ?? [];
  const products = r2(nn(i.warranty) + nn(i.gap));
  const fees = r2(nn(i.docFee) + nn(i.titleRegFee) + nn(i.otherFees) + extra.reduce((s, f) => s + nn(f.amount), 0));
  const taxable = nn(i.sellingPrice) + nn(i.accessories) + (i.docFeeTaxable ? nn(i.docFee) : 0)
    + extra.filter((f) => f.taxable).reduce((s, f) => s + nn(f.amount), 0)
    + (i.productsTaxable ? products : 0)
    - (i.tradeReducesTax ? tradeAllowance : 0) - (i.rebateReducesTax ? nn(i.rebate) : 0);
  const taxableAmount = r2(Math.max(0, taxable));
  const rate = nn(i.taxRatePct) / 100;

  if (type === "lease" && leaseReady(i)) {
    // Monthly-tax lease model. Some states tax upfront; the disclaimer covers that.
    const capCost = r2(Math.max(0, nn(i.sellingPrice) + nn(i.accessories) + products + fees - nn(i.rebate) - nn(i.cashDown) - tradeEquity));
    const residual = r2(nn(i.msrp) * nn(i.residualPct) / 100);
    const n = i.termMonths;
    const depreciation = r2(Math.max(0, capCost - residual) / n);
    const rent = r2((capCost + residual) * nn(i.moneyFactor));
    const basePayment = r2(depreciation + rent);
    const monthlyTax = r2(basePayment * rate);
    const pay = r2(basePayment + monthlyTax);
    return {
      tradeAllowance, tradePayoff, tradeEquity, taxableAmount: basePayment, salesTax: r2(monthlyTax * n), fees, products,
      totalPrice: capCost, amountFinanced: capCost, monthlyPayment: pay, totalOfPayments: r2(pay * n),
      financeCharge: r2(rent * n), cashDue: r2(nn(i.cashDown)),
      lease: { capCost, residual, depreciation, rent, basePayment, monthlyTax },
    };
  }

  const salesTax = r2(taxableAmount * rate);
  const totalPrice = r2(nn(i.sellingPrice) + nn(i.accessories) + products + fees + salesTax);
  const owed = r2(totalPrice - nn(i.rebate) - nn(i.cashDown) - tradeEquity);
  if (type === "cash") {
    return { tradeAllowance, tradePayoff, tradeEquity, taxableAmount, salesTax, fees, products, totalPrice,
      amountFinanced: 0, monthlyPayment: 0, totalOfPayments: 0, financeCharge: 0, cashDue: r2(Math.max(0, totalPrice - nn(i.rebate) - tradeEquity)) };
  }
  const amountFinanced = Math.max(0, owed);
  const pay = monthlyPayment(amountFinanced, nn(i.aprPct), i.termMonths);
  const totalOfPayments = r2(pay * (amountFinanced > 0 ? i.termMonths : 0));
  return {
    tradeAllowance, tradePayoff, tradeEquity, taxableAmount, salesTax, fees, products, totalPrice,
    amountFinanced, monthlyPayment: pay, totalOfPayments,
    financeCharge: r2(Math.max(0, totalOfPayments - amountFinanced)), cashDue: r2(nn(i.cashDown)),
  };
}

export function termComparison(i: PencilInputs, terms = [36, 48, 60, 72, 84]) {
  return terms.map((t) => ({ termMonths: t, monthlyPayment: calculatePencil({ ...i, termMonths: t }).monthlyPayment }));
}

/** Payment matrix: rows = APRs, columns = terms. */
export function paymentMatrix(i: PencilInputs, aprs: number[], terms: number[]) {
  return aprs.map((apr) => ({ apr, payments: terms.map((t) => calculatePencil({ ...i, aprPct: apr, termMonths: t }).monthlyPayment) }));
}

/** Expand a scenario request (e.g. Dave's) into concrete pencil inputs. Only terms, down, APR change. */
export type ScenarioRequest = { label: string; termMonths?: number | undefined; cashDown?: number | undefined; aprPct?: number | undefined };
export function applyScenario(base: PencilInputs, s: ScenarioRequest): PencilInputs {
  return { ...base, ...(s.termMonths != null ? { termMonths: s.termMonths } : {}), ...(s.cashDown != null ? { cashDown: s.cashDown } : {}), ...(s.aprPct != null ? { aprPct: s.aprPct } : {}) };
}
