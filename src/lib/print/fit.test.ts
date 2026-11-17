import { describe, it, expect } from 'vitest';
import { fitText, wordWrap, MIN_FIT_PT } from './fit';
// Monospace-ish mock: each char is 0.5 * pt * 25.4/72 mm wide.
const measure = (s: string, pt: number) => s.length * 0.5 * pt * 25.4 / 72;

describe('sticker text auto-fit', () => {
  it('shrinks a six-figure selling price onto one line without changing any digit', () => {
    const text = 'Selling price: $123,456.00';
    const r = fitText(measure, [text, '$123,456.00'], 14, 40, 6);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.lines.join(' ')).toBe(text); expect(r.pt).toBeLessThan(14); expect(r.labelDropped).toBe(false); }
  });
  it('keeps the template size when it already fits', () => {
    const r = fitText(measure, ['Selling price: $9,995.00'], 10, 91.6, 5);
    expect(r.ok && r.pt).toBe(10);
  });
  it('drops only the label (never digits) when label+value cannot fit', () => {
    const r = fitText(measure, ['Selling price: $123,456.00', '$123,456.00'], 10, 12, 2);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.lines).toEqual(['$123,456.00']); expect(r.labelDropped).toBe(true); expect(r.pt).toBeGreaterThanOrEqual(MIN_FIT_PT); }
  });
  it('reports a genuinely unusable box instead of clipping', () => {
    expect(fitText(measure, ['Selling price: $123,456.00', '$123,456.00'], 10, 3, 1).ok).toBe(false);
  });
  it('never splits a price across lines', () => {
    expect(wordWrap(measure, '$123,456.00', 10, 5)).toBeNull();
  });
});
