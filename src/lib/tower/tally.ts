// Pure delivered-unit tally for the Sales Tower board. A delivery credited to N salespeople gives each 1/N
// (half split = 0.5), while the store total counts the delivery once. No goals or splits are invented.
export type Delivery = { id: string; date: string; credited: readonly string[] };
export type Mark = { deliveryId: string; share: number };

/** Week-of-month column (0-based, days 1–7 = 0 … 29–31 = 4) for deliveries in the given month. */
export const weekOfMonth = (d: Date) => Math.min(4, Math.floor((d.getDate() - 1) / 7));
export const weeksInMonth = (year: number, month: number) => Math.ceil(new Date(year, month + 1, 0).getDate() / 7);

export function tally(deliveries: readonly Delivery[], year: number, month: number) {
  const cols = weeksInMonth(year, month);
  const byPerson = new Map<string, { cols: Mark[][]; total: number }>();
  let store = 0;
  const storeCols = Array(cols).fill(0) as number[];
  for (const d of deliveries) {
    const dt = new Date(d.date);
    if (dt.getFullYear() !== year || dt.getMonth() !== month) continue;
    const people = [...new Set(d.credited.filter(Boolean))];
    if (!people.length) continue;
    const c = weekOfMonth(dt);
    store += 1; storeCols[c]! += 1;
    const share = 1 / people.length;
    for (const p of people) {
      const row = byPerson.get(p) ?? { cols: Array.from({ length: cols }, () => [] as Mark[]), total: 0 };
      row.cols[c]!.push({ deliveryId: d.id, share }); row.total += share;
      byPerson.set(p, row);
    }
  }
  return { byPerson, store, storeCols, cols };
}
/** "X" for a whole unit, "/" for a half split, otherwise the fraction. */
export const markGlyph = (share: number) => (share >= 1 ? "X" : share === 0.5 ? "/" : share.toFixed(2).replace(/^0/, ""));
export const fmtUnits = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
