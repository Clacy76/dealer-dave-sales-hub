// Avery Letter-sheet presets. Dimensions are taken from Avery's published template
// specifications (inches converted to mm). Packages and printers vary: every preset is
// marked "confirm" and dealers must measure their own sheet before production printing.
import type { Layout } from './model';

export type AveryPreset = {
  id: string;
  product: string; // Avery product number(s)
  name: string;
  orientation: 'portrait';
  labelW: number; labelH: number; // mm
  rows: number; columns: number;
  marginX: number; marginY: number; // left / top margin mm
  pitchX: number; pitchY: number; // mm, label origin to next label origin
  use: 'qr-label' | 'sticker' | 'addendum';
};

const inch = (n: number) => Math.floor(n * 25.4 * 1000 + 1e-6) / 1000; // floor: never exceed the sheet
const p = (id: string, product: string, name: string, w: number, h: number, rows: number, columns: number, mx: number, my: number, px: number, py: number, use: AveryPreset['use']): AveryPreset => ({
  id, product, name, orientation: 'portrait', labelW: inch(w), labelH: inch(h), rows, columns, marginX: inch(mx), marginY: inch(my), pitchX: inch(px), pitchY: inch(py), use,
});

export const AVERY_PRESETS: AveryPreset[] = [
  p('5160', '5160 / 8160 / 5260', 'Address labels 1" × 2-5/8" (30 per sheet)', 2.625, 1, 10, 3, 0.1875, 0.5, 2.75, 1, 'qr-label'),
  p('5163', '5163 / 8163 / 5263', 'Shipping labels 2" × 4" (10 per sheet)', 4, 2, 5, 2, 0.15625, 0.5, 4.1875, 2, 'qr-label'),
  p('5164', '5164 / 8164', 'Shipping labels 3-1/3" × 4" (6 per sheet)', 4, 10 / 3, 3, 2, 0.15625, 0.5, 4.1875, 10 / 3, 'sticker'),
  p('94215', '94215', 'Presta rectangle stickers 3-1/3" × 4" (6 per sheet)', 4, 10 / 3, 3, 2, 0.15625, 0.5, 4.1875, 10 / 3, 'sticker'),
  p('5126', '5126 / 8126', 'Half-sheet labels 5-1/2" × 8-1/2" (2 per sheet)', 8.5, 5.5, 2, 1, 0, 0, 8.5, 5.5, 'sticker'),
  p('5165', '5165 / 8165', 'Full-sheet label 8-1/2" × 11" (window addendum)', 8.5, 11, 1, 1, 0, 0, 8.5, 11, 'addendum'),
];

export function presetLayout(a: AveryPreset, start = 1): Layout {
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { rows: a.rows, columns: a.columns, marginX: r(a.marginX), marginY: r(a.marginY), gapX: r(a.columns > 1 ? a.pitchX - a.labelW : 0), gapY: r(a.rows > 1 ? a.pitchY - a.labelH : 0), start, productId: a.id, offsetX: 0, offsetY: 0, scale: 1 };
}

/** Build a custom preset from measurements the dealer reads off their own package. */
export function customPreset(m: { labelW: number; labelH: number; rows: number; columns: number; marginX: number; marginY: number; pitchX: number; pitchY: number }): AveryPreset {
  return { id: 'custom', product: 'Custom (dealer-measured)', name: 'Custom measurements', orientation: 'portrait', use: 'sticker', ...m };
}

/** Errors when a preset cannot physically fit Letter paper or labels overlap. */
export function validatePreset(a: AveryPreset): string[] {
  const e: string[] = [];
  const nums = [a.labelW, a.labelH, a.marginX, a.marginY, a.pitchX, a.pitchY];
  if (!nums.every((n) => Number.isFinite(n) && n >= 0) || !Number.isInteger(a.rows) || !Number.isInteger(a.columns) || a.rows < 1 || a.columns < 1) return ['Enter positive measurements and whole-number rows/columns.'];
  if (a.columns > 1 && a.pitchX < a.labelW - 0.001) e.push('Horizontal pitch is smaller than label width (labels would overlap).');
  if (a.rows > 1 && a.pitchY < a.labelH - 0.001) e.push('Vertical pitch is smaller than label height (labels would overlap).');
  if (a.marginX + (a.columns - 1) * a.pitchX + a.labelW > 215.9 + 0.01) e.push('Labels extend past the right edge of Letter paper.');
  if (a.marginY + (a.rows - 1) * a.pitchY + a.labelH > 279.4 + 0.01) e.push('Labels extend past the bottom edge of Letter paper.');
  return e;
}
