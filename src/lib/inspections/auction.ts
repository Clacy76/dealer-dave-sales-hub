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

/** Facts Dave may use for an auction question, built only from a saved dealer inspection. Lists unknowns explicitly; never adds market data. */
export type AuctionDaveContext = { vehicle: Record<string, string>; vinConfirmed: boolean; notes: string; auction: Omit<AuctionInfo, 'comps'> & { comps: Comp[] } | null; worksheet: Worksheet | null; observations: { summary: string; areas: unknown[]; mechanicChecks: string[]; limitations: string[] } | null; unknowns: string[] };
export function auctionDaveContext(row: { vin: string; vehicle: unknown; notes: string; auction: unknown; assessment: unknown }): AuctionDaveContext {
  const v = (row.vehicle && typeof row.vehicle === 'object' ? row.vehicle : {}) as Record<string, unknown>;
  const vehicle: Record<string, string> = {};
  for (const k of ['vin', 'year', 'make', 'model', 'trim', 'body', 'engine', 'mileage']) { const x = v[k]; if (typeof x === 'string' && x.trim()) vehicle[k] = x.trim().slice(0, 120); }
  const a = row.auction && typeof row.auction === 'object' ? { ...emptyAuction(), ...(row.auction as Partial<AuctionInfo>) } : null;
  if (a) a.comps = Array.isArray(a.comps) ? a.comps.slice(0, 10) : [];
  const s = row.assessment && typeof row.assessment === 'object' ? row.assessment as Record<string, unknown> : null;
  const observations = s ? { summary: String(s['summary'] ?? '').slice(0, 1500), areas: Array.isArray(s['areas']) ? s['areas'].slice(0, 6) : [], mechanicChecks: Array.isArray(s['mechanicChecks']) ? s['mechanicChecks'].map(String).slice(0, 20) : [], limitations: Array.isArray(s['limitations']) ? s['limitations'].map(String).slice(0, 20) : [] } : null;
  const worksheet = a ? maxBidWorksheet(a) : null;
  const unknowns = ['Market value, book values and auction comps (DealerIQ has no valuation or auction feed)', 'Vehicle history report (no history provider connected)', 'Mechanical condition beyond photos (not a mechanical inspection)'];
  if (!row.vin || !v['vinDecoded']) unknowns.unshift('VIN not confirmed/decoded');
  if (!vehicle['mileage']) unknowns.push('Mileage');
  if (!observations) unknowns.push('Photo inspection not run yet');
  if (worksheet && !worksheet.ok) unknowns.push(`Worksheet inputs: ${worksheet.missing.join(', ')}`);
  return { vehicle, vinConfirmed: !!row.vin && !!v['vinDecoded'], notes: (row.notes ?? '').slice(0, 4000), auction: a, worksheet, observations, unknowns };
}

/** Deterministic answer when AI is unavailable: restates only supplied facts. */
export function auctionFallback(c: AuctionDaveContext): string {
  const car = [c.vehicle['year'], c.vehicle['make'], c.vehicle['model'], c.vehicle['trim']].filter(Boolean).join(' ') || 'This vehicle';
  const w = c.worksheet;
  const bid = w?.ok ? `Your worksheet max bid is $${w.maxBid.toLocaleString()} (your inputs only, not a valuation).` : 'No max bid yet — fill every worksheet input.';
  return `${car}. ${bid} Unknown: ${c.unknowns.join('; ')}. Ask the seller about title status, announcements, prior damage and service records.`;
}
