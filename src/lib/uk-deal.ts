/**
 * UK preview deal calculator. Pure, illustrative and deliberately separate from the US deal maths:
 * no tax tables, money factors, rate programmes or defaults are shared or assumed. All results are pence integers.
 */
export const UK_DEAL_DISCLAIMER = 'Illustrative calculation only. Not a finance offer or approval. Final terms, APR and eligibility must be confirmed by the dealer/lender.';
export const UK_NO_PCH_QUOTE = 'No verified PCH quote available';
export const UK_DEAL_LIMITS = { maxPounds: 10_000_000, minTerm: 6, maxTerm: 84, maxRatePct: 100 } as const;
export const UK_DEAL_ASSUMPTIONS = [
  'The vehicle price is assumed to include VAT. It is a demonstration figure, not confirmed by any dealer.',
  'The cash deposit and any part-exchange are applied at the start of the agreement.',
  'Regular payments are equal, monthly and paid at the end of each month; the first falls one month after the start.',
  'Interest uses the annual rate you enter, divided by 12 and compounded monthly. It is a nominal rate, not an APR; a lender\u2019s APR also reflects fees and timing and may differ.',
  'On PCP, the optional final payment falls due with the last monthly payment. It is a figure you enter, not a lender quote or a guarantee of the car\u2019s future value.',
  'Only fees you enter are included. No tax, fee, early-settlement or ownership outcome is promised by an estimate.',
] as const;
export const UK_DEMO_CARS = [
  { id: 'demo-hatch', name: 'Demonstration hatchback', detail: '2022 · petrol · manual · 21,400 miles', price: 16495 },
  { id: 'demo-suv', name: 'Demonstration family SUV', detail: '2021 · hybrid · automatic · 34,900 miles', price: 24950 },
  { id: 'demo-ev', name: 'Demonstration electric car', detail: '2023 · electric · automatic · 12,300 miles', price: 29750 },
] as const;

export type UkFee = { label: string; amount: number | null; financed: boolean };
export type UkDealInput = {
  price: number | null; deposit: number | null; partExValuation: number | null; settlement: number | null;
  fees: readonly UkFee[]; termMonths: number | null; annualRatePct: number | null; balloon: number | null;
};
export type UkBase = { price: number; deposit: number; valuation: number; settlement: number; netEquity: number; feesTotal: number; financedFees: number; upfrontFees: number };
export type UkCash = { errors: string[]; base: UkBase | null; balanceDue: number | null; totalPayable: number | null };
export type UkEstimate = { monthly: number; payments: number; finalRegularPayment: number; totalRegular: number; financeCharge: number };
export type UkHp = { errors: string[]; base: UkBase | null; amountFinanced: number | null; estimate: (UkEstimate & { totalRepayment: number; totalPayable: number }) | null };
export type UkPcp = { errors: string[]; base: UkBase | null; amountFinanced: number | null; estimate: (UkEstimate & { balloon: number; totalIfReturned: number; totalIfKept: number }) | null };
export type UkPchQuote = { verifiedBy: string; initialRental: number; monthlyRental: number; termMonths: number; annualMiles: number };

const gbpFormat = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
export const formatGbp = (pence: number) => gbpFormat.format(pence / 100);

function pence(value: number | null, label: string, errors: string[], required = false): number {
  if (value === null) { if (required) errors.push(`Enter the ${label}.`); return 0; }
  if (!Number.isFinite(value)) { errors.push(`The ${label} must be a number.`); return 0; }
  if (value < 0) { errors.push(`The ${label} cannot be negative.`); return 0; }
  if (value > UK_DEAL_LIMITS.maxPounds) { errors.push(`The ${label} is too large for this preview (maximum ${formatGbp(UK_DEAL_LIMITS.maxPounds * 100)}).`); return 0; }
  const p = Math.round(value * 100);
  if (Math.abs(value * 100 - p) > 1e-6) { errors.push(`The ${label} must be in pounds and whole pence.`); return 0; }
  return p;
}

function readBase(input: UkDealInput): { errors: string[]; base: UkBase | null } {
  const errors: string[] = [];
  const price = pence(input.price, 'vehicle price', errors, true);
  if (input.price === 0) errors.push('The vehicle price must be more than zero.');
  const deposit = pence(input.deposit, 'cash deposit', errors);
  const valuation = pence(input.partExValuation, 'part-exchange valuation', errors);
  const settlement = pence(input.settlement, 'settlement balance', errors);
  let financedFees = 0, upfrontFees = 0;
  input.fees.forEach((fee, index) => {
    const name = fee.label.trim() || `fee ${index + 1}`;
    if (fee.amount === null) { errors.push(`Enter an amount for ${name}, or remove it.`); return; }
    const amount = pence(fee.amount, `amount for ${name}`, errors);
    if (fee.financed) financedFees += amount; else upfrontFees += amount;
  });
  if (errors.length) return { errors, base: null };
  return { errors, base: { price, deposit, valuation, settlement, netEquity: valuation - settlement, feesTotal: financedFees + upfrontFees, financedFees, upfrontFees } };
}

const EXCESS = 'The cash deposit and part-exchange equity come to more than the amount they are set against. Reduce the deposit; nothing has been adjusted for you.';

export function ukCash(input: UkDealInput): UkCash {
  const { errors, base } = readBase(input);
  if (!base) return { errors, base, balanceDue: null, totalPayable: null };
  const balanceDue = base.price + base.feesTotal - base.deposit - base.netEquity;
  if (balanceDue < 0) return { errors: [EXCESS], base, balanceDue: null, totalPayable: null };
  return { errors, base, balanceDue, totalPayable: base.deposit + balanceDue + Math.max(base.netEquity, 0) };
}

type Terms = { errors: string[]; base: UkBase | null; amountFinanced: number | null; months: number | null; rate: number | null };
function readTerms(input: UkDealInput): Terms {
  const { errors, base } = readBase(input);
  let amountFinanced: number | null = null;
  if (base) {
    const financed = base.price + base.financedFees - base.deposit - base.netEquity;
    if (financed < 0) errors.push(EXCESS);
    else if (financed === 0) errors.push('There is nothing left to finance. See the Cash tab instead.');
    else amountFinanced = financed;
  }
  let months: number | null = null;
  const term = input.termMonths;
  if (term === null) errors.push('Enter a term in months.');
  else if (!Number.isFinite(term) || !Number.isInteger(term)) errors.push('The term must be a whole number of months.');
  else if (term < UK_DEAL_LIMITS.minTerm || term > UK_DEAL_LIMITS.maxTerm) errors.push(`The term must be between ${UK_DEAL_LIMITS.minTerm} and ${UK_DEAL_LIMITS.maxTerm} months.`);
  else months = term;
  let rate: number | null = null;
  const pct = input.annualRatePct;
  if (pct === null) errors.push('Enter an illustrative annual interest rate to see a monthly estimate. No rate is assumed or suggested.');
  else if (!Number.isFinite(pct)) errors.push('The illustrative annual interest rate must be a number.');
  else if (pct < 0) errors.push('The illustrative annual interest rate cannot be negative.');
  else if (pct > UK_DEAL_LIMITS.maxRatePct) errors.push(`The illustrative annual interest rate is too high for this preview (maximum ${UK_DEAL_LIMITS.maxRatePct}%).`);
  else rate = pct;
  return { errors, base, amountFinanced, months, rate };
}

/** Equal month-end payments repaying `financed` and leaving `balloon` due with the last payment. */
function schedule(financed: number, balloon: number, ratePct: number, months: number): UkEstimate | null {
  const r = ratePct / 1200;
  if (r === 0) {
    const monthly = Math.round((financed - balloon) / months);
    const last = financed - balloon - monthly * (months - 1);
    if (monthly <= 0 || last <= 0) return null;
    return { monthly, payments: months, finalRegularPayment: last, totalRegular: financed - balloon, financeCharge: 0 };
  }
  const discount = Math.pow(1 + r, -months);
  const monthly = Math.round(((financed - balloon * discount) * r) / (1 - discount));
  if (monthly <= 0) return null;
  return { monthly, payments: months, finalRegularPayment: monthly, totalRegular: monthly * months, financeCharge: monthly * months + balloon - financed };
}
const TOO_SMALL = 'These figures leave nothing to repay monthly. Check the amounts entered.';

export function ukHp(input: UkDealInput): UkHp {
  const { errors, base, amountFinanced, months, rate } = readTerms(input);
  if (!base || amountFinanced === null || months === null || rate === null) return { errors, base, amountFinanced, estimate: null };
  const plan = schedule(amountFinanced, 0, rate, months);
  if (!plan) return { errors: [TOO_SMALL], base, amountFinanced, estimate: null };
  return { errors, base, amountFinanced, estimate: { ...plan, totalRepayment: plan.totalRegular, totalPayable: base.deposit + base.upfrontFees + Math.max(base.netEquity, 0) + plan.totalRegular } };
}

export function ukPcp(input: UkDealInput): UkPcp {
  const { errors, base, amountFinanced, months, rate } = readTerms(input);
  const local: string[] = [];
  const balloon = input.balloon === null ? null : pence(input.balloon, 'optional final payment', local);
  if (input.balloon === null) errors.push('Enter an optional final payment (sometimes called a GFV or balloon) to see a PCP estimate. None is assumed.');
  errors.push(...local);
  if (balloon !== null && !local.length && amountFinanced !== null && balloon > amountFinanced) errors.push('The optional final payment cannot be more than the amount financed.');
  if (errors.length || !base || amountFinanced === null || months === null || rate === null || balloon === null) return { errors, base, amountFinanced, estimate: null };
  const plan = schedule(amountFinanced, balloon, rate, months);
  if (!plan) return { errors: [TOO_SMALL], base, amountFinanced, estimate: null };
  const totalIfReturned = base.deposit + base.upfrontFees + Math.max(base.netEquity, 0) + plan.totalRegular;
  return { errors, base, amountFinanced, estimate: { ...plan, balloon, totalIfReturned, totalIfKept: totalIfReturned + balloon } };
}

/** PCH is never calculated here. Only a quote supplied and verified elsewhere may be shown; the preview has none. */
export function ukPch(quote: UkPchQuote | null): { available: false; message: string } | { available: true; quote: UkPchQuote } {
  return quote ? { available: true, quote } : { available: false, message: UK_NO_PCH_QUOTE };
}
