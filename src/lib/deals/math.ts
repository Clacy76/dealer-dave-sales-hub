// Pure deal-desk math. Estimates only: taxes and fees vary by jurisdiction and must be confirmed by the dealership.
export type TradeInput = { allowance: number; payoff: number };
export type PencilInputs = {
  sellingPrice: number;
  accessories: number;        // dealer-added products/accessories
  docFee: number;
  titleRegFee: number;        // government fees, not taxed
  otherFees: number;
  docFeeTaxable: boolean;
  taxRatePct: number;
  tradeReducesTax: boolean;
  rebate: number;
  rebateReducesTax: boolean;
  cashDown: number;
  trades: TradeInput[];
  termMonths: number;
  aprPct: number;
};
export type PencilResults = {
  tradeAllowance: number; tradePayoff: number; tradeEquity: number;
  taxableAmount: number; salesTax: number; fees: number;
  totalPrice: number; amountFinanced: number; monthlyPayment: number;
  totalOfPayments: number; financeCharge: number; cashDue: number;
};

export const DEAL_DISCLAIMER =
  "Estimate only. Tax, title, registration and fee rules vary by state, county and city. Confirm figures with your dealership's jurisdiction before presenting to a customer. Not a credit approval or financing offer.";

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const nn = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function monthlyPayment(principal: number, aprPct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = aprPct / 100 / 12;
  if (r === 0) return r2(principal / months);
  return r2((principal * r) / (1 - Math.pow(1 + r, -months)));
}

export function validatePencil(i: PencilInputs): string[] {
  const e: string[] = [];
  if (!(i.sellingPrice > 0)) e.push("Selling price is required.");
  if (i.taxRatePct < 0 || i.taxRatePct > 20) e.push("Tax rate must be between 0% and 20%.");
  if (!Number.isInteger(i.termMonths) || i.termMonths < 1 || i.termMonths > 96) e.push("Term must be 1–96 months.");
  if (i.aprPct < 0 || i.aprPct > 36) e.push("APR must be between 0% and 36%.");
  for (const v of [i.accessories, i.docFee, i.titleRegFee, i.otherFees, i.rebate, i.cashDown]) if (v < 0) { e.push("Amounts cannot be negative."); break; }
  if (i.trades.some((t) => t.allowance < 0 || t.payoff < 0)) e.push("Trade amounts cannot be negative.");
  return e;
}

export function calculatePencil(i: PencilInputs): PencilResults {
  const tradeAllowance = r2(i.trades.reduce((s, t) => s + nn(t.allowance), 0));
  const tradePayoff = r2(i.trades.reduce((s, t) => s + nn(t.payoff), 0));
  const tradeEquity = r2(tradeAllowance - tradePayoff);
  const taxable = nn(i.sellingPrice) + nn(i.accessories) + (i.docFeeTaxable ? nn(i.docFee) : 0)
    - (i.tradeReducesTax ? tradeAllowance : 0) - (i.rebateReducesTax ? nn(i.rebate) : 0);
  const taxableAmount = r2(Math.max(0, taxable));
  const salesTax = r2(taxableAmount * nn(i.taxRatePct) / 100);
  const fees = r2(nn(i.docFee) + nn(i.titleRegFee) + nn(i.otherFees));
  const totalPrice = r2(nn(i.sellingPrice) + nn(i.accessories) + fees + salesTax);
  const owed = r2(totalPrice - nn(i.rebate) - nn(i.cashDown) - tradeEquity);
  const amountFinanced = Math.max(0, owed);
  const pay = monthlyPayment(amountFinanced, nn(i.aprPct), i.termMonths);
  const totalOfPayments = r2(pay * (amountFinanced > 0 ? i.termMonths : 0));
  return {
    tradeAllowance, tradePayoff, tradeEquity, taxableAmount, salesTax, fees, totalPrice,
    amountFinanced, monthlyPayment: pay, totalOfPayments,
    financeCharge: r2(Math.max(0, totalOfPayments - amountFinanced)),
    cashDue: r2(nn(i.cashDown)),
  };
}

export function termComparison(i: PencilInputs, terms = [36, 48, 60, 72, 84]) {
  return terms.map((t) => ({ termMonths: t, monthlyPayment: calculatePencil({ ...i, termMonths: t }).monthlyPayment }));
}
