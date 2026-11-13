/** Dealer inspection metadata and the transparent max-bid worksheet. Pure: every number comes from a dealer-entered input; nothing is estimated or fetched. */
export type DealerMode = 'inspect' | 'auction';
export type Comp = { source: string; price: string; mileage: string; note: string };
export type AuctionInfo = {
  source: string; lot: string; sellerClaims: string; disclosures: string; conditionGrade: string;
  buyerFee: string; otherFees: string; transport: string; recon: string; targetRetail: string; desiredGross: string;
  comps: Comp[];
};
export type DealerFields = { mode: DealerMode; vehicleId: string | null; tradeInId: string | null; candidate: boolean; notes: string; auction: AuctionInfo | null; createdBy?: string };

export const emptyAuction = (): AuctionInfo => ({ source: '', lot: '', sellerClaims: '', disclosures: '', conditionGrade: '', buyerFee: '', otherFees: '', transport: '', recon: '', targetRetail: '', desiredGross: '', comps: [] });

/** Parses a dealer-typed money value; blank or invalid → null (never 0). */
export function money(s: string): number | null {
  const t = s.replace(/[$,\s]/g, '');
  if (!t || !/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}

export type Worksheet = { ok: true; retailBasis: number; retailFrom: 'target' | 'comps'; costs: { label: string; amount: number }[]; maxBid: number } | { ok: false; missing: string[] };

/** Max bid = retail basis − buyer fee − other fees − transport − recon − desired gross.
 *  Retail basis is the dealer's target retail, else the average of dealer-entered comp prices. Any missing required input → no number. */
export function maxBidWorksheet(a: AuctionInfo): Worksheet {
  const compPrices = a.comps.map(c => money(c.price)).filter((n): n is number => n !== null);
  const target = money(a.targetRetail);
  const retail = target ?? (compPrices.length ? compPrices.reduce((s, n) => s + n, 0) / compPrices.length : null);
  const fields: [string, string][] = [['Buyer fee', a.buyerFee], ['Other fees', a.otherFees], ['Transport', a.transport], ['Estimated recon', a.recon], ['Desired gross', a.desiredGross]];
  const missing = fields.filter(([, v]) => money(v) === null).map(([l]) => l);
  if (retail === null) missing.unshift('Target retail or at least one comp price');
  if (missing.length) return { ok: false, missing };
  const costs = fields.map(([label, v]) => ({ label, amount: money(v)! }));
  return { ok: true, retailBasis: Math.round(retail! * 100) / 100, retailFrom: target !== null ? 'target' : 'comps', costs, maxBid: Math.round((retail! - costs.reduce((s, c) => s + c.amount, 0)) * 100) / 100 };
}
