import { describe, expect, it } from 'vitest';
import { resolveStock, stockForTemplate } from './stock';
import { stockById } from './stock';
import { designPreset, type Template } from './model';

const s94215 = stockById('94215'), s5126 = stockById('5126'), s5165 = stockById('5165');
if (!s94215 || !s5126 || !s5165) throw new Error('Missing stock fixtures');
const current: Template = { ...designPreset('sticker', s94215.labelW, s94215.labelH), accent: 'teal' };

describe('sticker stock drives layout', () => {
  it('switching stock uses that stock geometry, not the previous offsets', () => {
    const r = resolveStock(s5126, { versions: [], current, calibrations: { '94215': { offsetX: 3, offsetY: 2, scale: 0.98 } } });
    expect([r.layout.rows, r.layout.columns, r.layout.productId]).toEqual([2, 1, '5126']);
    expect([r.layout.offsetX, r.layout.offsetY, r.layout.scale]).toEqual([0, 0, 1]);
    expect([r.config.width, r.config.height]).toEqual([s5126.labelW, s5126.labelH]);
    expect(r.config.accent).toBe('teal');
    expect(r.source).toBe('preset');
  });
  it('keeps saved printer offsets for the matching stock', () => {
    const r = resolveStock(s94215, { versions: [], current, calibrations: { '94215': { offsetX: 1.5, offsetY: -1, scale: 0.99 } } });
    expect([r.layout.rows, r.layout.columns]).toEqual([3, 2]);
    expect([r.layout.offsetX, r.layout.offsetY, r.layout.scale]).toEqual([1.5, -1, 0.99]);
    expect(r.source).toBe('current');
  });
  it('prefers a published saved template of the same size', () => {
    const cfg = { ...designPreset('addendum', s5165.labelW, s5165.labelH), sheet: { rows: 1, columns: 1, marginX: 0, marginY: 0, gapX: 0, gapY: 0, start: 1, productId: '5165', offsetX: 2, offsetY: 0, scale: 1 } };
    const r = resolveStock(s5165, { versions: [{ id: 'd', state: 'draft', version: 2, config: cfg }, { id: 'p', state: 'published', version: 1, config: cfg }], current, calibrations: {} });
    expect(r.versionId).toBe('p');
    expect(r.layout.offsetX).toBe(2);
  });
  it('maps legacy templates to their stock by size', () => {
    expect(stockForTemplate(current)?.labelW).toBe(s94215.labelW);
  });
  it('never automatically selects a draft-only matching size', () => {
    const r = resolveStock(s94215, { versions: [{ id: 'draft', state: 'draft', version: 7, config: current }], current, calibrations: {} });
    expect(r.versionId).toBeNull();
  });
  it('switching away and back restores the published design and exact stock layout', () => {
    const versions = [{ id: 'published', state: 'published', version: 1, config: current }, { id: 'draft', state: 'draft', version: 3, config: current }];
    const other = resolveStock(s5126, { versions, current, calibrations: {} });
    const back = resolveStock(s94215, { versions, current: other.config, calibrations: {} });
    expect(back.versionId).toBe('published');
    expect([back.layout.rows, back.layout.columns, back.layout.gapX, back.layout.marginY]).toEqual([3, 2, 4.762, 12.7]);
  });
});
