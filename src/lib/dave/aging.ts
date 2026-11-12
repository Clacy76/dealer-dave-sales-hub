/** Stock age uses dealer arrival facts only; ingestion/model-year timestamps are never inputs. */
export const DEFAULT_AGING_DAYS = 60;
export function agingThreshold(config: unknown): number {
  const n = typeof config === 'object' && config !== null && 'agingThresholdDays' in config ? config.agingThresholdDays : undefined;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 730 ? n : DEFAULT_AGING_DAYS;
}
export function stockAge(arrival: string | null | undefined, now = Date.now()): number | null {
  if (!arrival || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(arrival)) return null;
  const date = Date.parse(arrival);
  if (!Number.isFinite(date) || date > now) return null;
  return Math.floor((now - date) / 86400000);
}
export type AgeVehicle = { token: string; price: number | null; daysInStock?: number | null };
export type InventorySort = 'recommended' | 'price_asc' | 'price_desc' | 'aged';
export function rankComparables<T extends AgeVehicle>(rows: T[], threshold = DEFAULT_AGING_DAYS, sort: InventorySort = 'recommended'): T[] {
  const age = (v: T) => typeof v.daysInStock === 'number' && Number.isInteger(v.daysInStock) && v.daysInStock >= 0 ? v.daysInStock : null;
  return [...rows].sort((a, b) => {
    if (sort === 'price_desc') return (b.price ?? -Infinity) - (a.price ?? -Infinity) || a.token.localeCompare(b.token);
    if (sort === 'price_asc') return (a.price ?? Infinity) - (b.price ?? Infinity) || a.token.localeCompare(b.token);
    const aa = age(a), ba = age(b);
    if (sort === 'aged') return (ba ?? -Infinity) - (aa ?? -Infinity) || a.token.localeCompare(b.token);
    const aAged = aa !== null && aa >= threshold, bAged = ba !== null && ba >= threshold;
    if (aAged !== bAged) return aAged ? -1 : 1;
    if (aAged && bAged && aa !== null && ba !== null && aa !== ba) return ba - aa;
    return (a.price ?? Infinity) - (b.price ?? Infinity) || a.token.localeCompare(b.token);
  });
}
export type VerifiedSavings = { amount: number; dealerId: string; token: string; source: string; validUntil: string; eligible: boolean };
/** Only a server-validated, scoped, current special may substantiate a savings claim. */
export function verifiedSavings(s: VerifiedSavings | null, dealerId: string, token: string, now = Date.now()): boolean {
  return !!s && s.dealerId === dealerId && s.token === token && s.eligible && s.amount > 0 && Number.isFinite(s.amount) && /^https:\/\//.test(s.source) && Date.parse(s.validUntil) > now;
}
export function colorPivotReply(hasComparable: boolean, verified: boolean): string | null {
  if (!hasComparable) return null;
  return verified
    ? 'There’s a comparable option in another color with a verified dealer special. Would you like the team to check whether it applies to you? What else is flexible?'
    : 'Would you consider another color if the team could offer additional savings? I can check. Any savings would need the team’s confirmation. What else is flexible?';
}
export const AGING_RULES = `COMPARABLES: SHOPPING is already ordered by the dealer's aging threshold (default 60 days) within vehicles meeting known hard requirements; keep that order unless the shopper explicitly chooses another sort. Never describe vehicles as old or aged to customers or imply a discount because of stock age. Unknown age stays unknown. Do not infer age from model year, import time or lastSeen. For unknown towing or required features, label possibilities as needing exact-vehicle verification, never as satisfying must-haves. PREFERENCES: never silently drop a required color or feature. If PREFERENCES.colorUnavailable and PREFERENCES.hasColorAlternatives, ask: "Would you consider another color if the team could offer additional savings? I can check." Ask what is flexible. Until explicit agreement, alternatives are possibilities, not matches. No savings are verified by this inventory lookup: offer a consented desk pricing check, never promise a discount. If an optional feature is unavailable, ask if that feature is flexible before suggesting an otherwise comparable option. Never drop budget, body type, seats, towing or required features.`;