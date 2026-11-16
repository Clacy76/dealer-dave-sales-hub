import { describe, it, expect } from 'vitest';
import { AVERY_PRESETS, presetLayout, validatePreset, customPreset } from './avery';
import { addendumTotals, parseAddendumCSV } from './addendum';
import { designPreset, validateDesign, validateLayout, paginate, effectiveBleed, syncQr } from './model';

describe('Avery presets', () => {
  it('94215 uses the Avery six-label Letter sheet and preserves its product number', () => {
    const a = AVERY_PRESETS.find((p) => p.id === '94215');
    expect(a).toBeDefined();
    if (!a) throw new Error('Missing Avery 94215');
    expect([a.labelW, a.labelH, a.columns, a.rows, a.marginX, a.marginY]).toEqual([101.6, 84.666, 2, 3, 3.968, 12.7]);
    const layout = presetLayout(a);
    expect(layout).toMatchObject({ productId: '94215', gapX: 4.762, gapY: 0 });
    const template = designPreset(a.use, a.labelW, a.labelH);
    expect(validateLayout(layout, template)).toEqual([]);
    expect(paginate(Array.from({ length: 13 }, (_, i) => i), template, layout).map((page) => page.length)).toEqual([6, 6, 1]);
  });
  it('5160 is 1" x 2-5/8", 3 x 10, 0.5" top / 3/16" side margins', () => {
    const a = AVERY_PRESETS.find((p) => p.id === '5160')!;
    expect([a.labelW, a.labelH, a.columns, a.rows, a.marginY, a.marginX]).toEqual([66.675, 25.4, 3, 10, 12.7, 4.762]);
  });
  it('every preset fits Letter, and its starter design + layout validate', () => {
    for (const a of AVERY_PRESETS) {
      expect(validatePreset(a)).toEqual([]);
      const t = designPreset(a.use, a.labelW, a.labelH);
      expect(validateDesign(t)).toEqual([]);
      expect(validateLayout(presetLayout(a), t)).toEqual([]);
    }
  });
  it('rejects custom measurements that overlap or run off the sheet', () => {
    expect(validatePreset(customPreset({ labelW: 100, labelH: 50, rows: 2, columns: 2, marginX: 5, marginY: 5, pitchX: 90, pitchY: 50 }))).toContain('Horizontal pitch is smaller than label width (labels would overlap).');
    expect(validatePreset(customPreset({ labelW: 100, labelH: 50, rows: 6, columns: 2, marginX: 5, marginY: 5, pitchX: 105, pitchY: 50 }))).toContain('Labels extend past the bottom edge of Letter paper.');
  });
  it('bulk 5160 pagination: 65 vehicles from start label 3 = 3 pages, none lost or duplicated', () => {
    const a = AVERY_PRESETS.find((p) => p.id === '5160')!;
    const t = designPreset('qr-label', a.labelW, a.labelH);
    const pages = paginate(Array.from({ length: 65 }, (_, i) => i), t, { ...presetLayout(a), start: 3 });
    expect(pages.map((p) => p.length)).toEqual([28, 30, 7]);
    expect(new Set(pages.flat().map((e) => e.item)).size).toBe(65);
    expect(pages[0]![0]).toMatchObject({ slot: 2, y: 12.7 }); expect(pages[0]![0]!.x).toBeCloseTo(4.7625 + 2 * 69.85, 2);
  });
});

describe('Addendum totals never invent prices', () => {
  it('sums dealer items only; manufacturer equipment is listed but not added', () => {
    const t = addendumTotals([{ category: 'manufacturer_option', description: 'Audio', price: 1290 }, { category: 'dealer_accessory', description: 'Tint', price: 399.99 }, { category: 'dealer_fee', description: 'Doc fee', price: 0.01 }], 34120, 32900);
    expect(t.dealerTotal).toBe(400);
    expect(t.msrpPlusDealer).toBe(34520);
    expect(t.sellingPrice).toBe(32900);
  });
  it('an unpriced dealer item makes totals unavailable instead of guessing', () => {
    const t = addendumTotals([{ category: 'dealer_fee', description: 'Doc fee', price: null }], 30000, null);
    expect([t.dealerTotal, t.msrpPlusDealer, t.sellingPrice, t.missingDealerPrices]).toEqual([null, null, null, 1]);
  });
  it('missing MSRP leaves MSRP + dealer total unavailable', () => {
    expect(addendumTotals([], null, 1).msrpPlusDealer).toBeNull();
  });
});

describe('Addendum CSV', () => {
  const vehicles = [{ id: 'A', vin: '1HGCM82633A004352', stock_number: 'S1' }, { id: 'B', vin: null, stock_number: 'DUP' }, { id: 'C', vin: null, stock_number: 'DUP' }];
  it('matches VIN then stock, validates category and price, flags ambiguous stock', () => {
    const r = parseAddendumCSV('VIN,Stock #,Category,Description,Price\n1hgcm82633a004352,,dealer accessory,Tint,"$1,299.50"\n,S1,manufacturer,Audio,\n,DUP,fee,Doc,10\n,S1,bogus,X,1\n,S1,fee,Neg,-5\n,NOPE,fee,X,1', vehicles);
    expect(r.valid).toEqual([{ vehicle_id: 'A', category: 'dealer_accessory', description: 'Tint', price: 1299.5, row: 2 }, { vehicle_id: 'A', category: 'manufacturer_option', description: 'Audio', price: null, row: 3 }]);
    expect(r.errors.map((e) => e.row)).toEqual([4, 5, 6, 7]);
  });
  it('rejects files without required columns', () => {
    expect(parseAddendumCSV('vin,price\nX,1', vehicles).errors[0]?.message).toMatch(/Required columns/);
  });
});

describe('Design safety', () => {
  const t = designPreset('sticker', 101.6, 84.667);
  it('blocks elements overlapping the QR quiet zone and outside the safe area', () => {
    const q = t.elements!.find((e) => e.type === 'qr')!;
    const bad = { ...t, elements: [...t.elements!, { id: 'x', type: 'text' as const, x: q.x + 1, y: q.y + 1, w: 5, h: 5, text: 'hi' }, { id: 'y', type: 'title' as const, x: 0.5, y: 70, w: 20, h: 5 }] };
    const errs = validateDesign(bad);
    expect(errs).toContain('Custom text overlaps the QR code (keep the quiet zone clear).');
    expect(errs).toContain('Vehicle title is outside the 1.5 mm safe area.');
  });
  it('QR under 20 mm or missing is rejected; resizing keeps it square and mirrored for the server guard', () => {
    const small = syncQr({ ...t, elements: t.elements!.map((e) => (e.type === 'qr' ? { ...e, w: 15, h: 18 } : e)) });
    expect(small.qrSize).toBe(15);
    expect(validateDesign(small)).toContain('QR must be at least 20 mm.');
    expect(validateDesign({ ...t, elements: t.elements!.filter((e) => e.type !== 'qr') })).toContain('Add exactly one QR code.');
  });
  it('printer offsets/scale are bounded and bleed never exceeds half the gap', () => {
    const a = AVERY_PRESETS.find((p) => p.id === '5160')!;
    const qt = designPreset('qr-label', a.labelW, a.labelH);
    const l = presetLayout(a);
    expect(validateLayout({ ...l, offsetX: 7 }, qt)).toContain('Printer offsets must be within ±6 mm.');
    expect(validateLayout({ ...l, scale: 1.05 }, qt)).toContain('Scale correction must be 97%–103%.');
    expect(validateLayout({ ...l, offsetX: -5 }, qt)).toContain('Offsets/scale push labels off the Letter page.');
    expect(effectiveBleed({ ...qt, bleed: 3 }, l)).toBe(0); // 5160 rows touch: no bleed possible
    expect(effectiveBleed({ ...qt, bleed: 3 }, { ...l, gapX: 3, gapY: 3, marginX: 5, marginY: 5 })).toBe(1.5);
    expect(effectiveBleed({ ...qt, bleed: 3 }, presetLayout(AVERY_PRESETS.find((p) => p.id === '5165')!))).toBe(0);
  });
});
