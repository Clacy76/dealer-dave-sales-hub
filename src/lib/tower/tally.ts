// Pure delivered-unit tally for the Sales Tower board. A delivery credited to N salespeople gives each 1/N
// (half split = 0.5), while the store total counts the delivery once. No goals or splits are invented.
export type Delivery = { id: string; date: string; credited: readonly string[] };
export type Mark = { deliveryId: string; share: number };

export function tally(deliveries: readonly Delivery[], year: number) {
  const byPerson = new Map<string, { months: Mark[][]; total: number }>();
  let store = 0;
  const storeMonths = Array(12).fill(0) as number[];
  for (const d of deliveries) {
    const dt = new Date(d.date);
    if (dt.getFullYear() !== year) continue;
    const people = [...new Set(d.credited.filter(Boolean))];
    if (!people.length) continue;
    const m = dt.getMonth();
    store += 1; storeMonths[m]! += 1;
    const share = 1 / people.length;
    for (const p of people) {
      const row = byPerson.get(p) ?? { months: Array.from({ length: 12 }, () => [] as Mark[]), total: 0 };
      row.months[m]!.push({ deliveryId: d.id, share }); row.total += share;
      byPerson.set(p, row);
    }
  }
  return { byPerson, store, storeMonths };
}
/** "X" for a whole unit, "/" for a half split, otherwise the fraction. */
export const markGlyph = (share: number) => (share >= 1 ? "X" : share === 0.5 ? "/" : share.toFixed(2).replace(/^0/, ""));
export const fmtUnits = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
