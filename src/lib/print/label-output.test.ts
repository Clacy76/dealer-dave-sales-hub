import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { PNG } from 'pngjs';
import { labelPdf } from './label-output';
import { designPreset, defaultLayout, type Snapshot } from './model';

describe('individual label output', () => {
  const snapshot: Snapshot = { template: designPreset('qr-label', 50, 80), template_name: 'Fixture', template_version: 1, layout: { ...defaultLayout, start: 5 }, items: [1, 2, 3].map(n => ({ id: String(n), title: 'Fixture', destination: `https://fixture.example.com/${n}` })) };
  it('uses exact 50 × 80 mm pages, one per vehicle, ignoring Letter start slots', async () => {
    const png = new PNG({ width: 2, height: 2 });
    const rendered: string[] = [];
    const doc = await PDFDocument.load(await labelPdf(snapshot, async item => { rendered.push(item.id); return `data:image/png;base64,${PNG.sync.write(png).toString('base64')}`; }));
    expect(rendered).toEqual(['1', '2', '3']);
    expect(doc.getPageCount()).toBe(3);
    for (const page of doc.getPages()) {
      expect(page.getWidth()).toBeCloseTo(50 * 72 / 25.4, 5);
      expect(page.getHeight()).toBeCloseTo(80 * 72 / 25.4, 5);
    }
  });
  it('refuses empty exports', async () => {
    await expect(labelPdf({ ...snapshot, items: [] }, async () => '')).rejects.toThrow('Select vehicles first.');
  });
});