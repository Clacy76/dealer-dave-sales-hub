import { describe, it, expect } from 'vitest';
import { AVERY_PRESETS, presetLayout } from './avery';
import { validateDesign, validateLayout, paginate } from './model';
import { vehicleSticker, isVehicleSticker, stickerDealerName, stickerStyleForDealer, vehicleStickerName, HILINE_STICKER_DEALER, RICHARDSON_STICKER_DEALER, CLAY_COOLEY_STICKER_NAME } from './vehicle-sticker';
import { stickerBlockers } from './readiness';

describe('built-in vehicle stickers', () => {
  it('uses the confirmed Highline sticker override without affecting another store', () => {
    expect(stickerDealerName(HILINE_STICKER_DEALER, 'Hiline Motors')).toBe('Highline Motors');
    expect(stickerDealerName('other-dealer', 'Hiline Motors')).toBe('Hiline Motors');
  });
  it('matches the supplied Clay Cooley reference only for Richardson', () => {
    expect(stickerDealerName(RICHARDSON_STICKER_DEALER, 'Clay Cooley Volkswagen of Richardson')).toBe('Clay Cooley VW of Richardson');
    expect(stickerStyleForDealer(RICHARDSON_STICKER_DEALER)).toBe('clay-cooley-reference');
    expect(stickerStyleForDealer('other-dealer')).toBeUndefined();
    expect(vehicleStickerName(RICHARDSON_STICKER_DEALER)).toBe(CLAY_COOLEY_STICKER_NAME);
    const t = vehicleSticker(101.6, 84.666, stickerDealerName(RICHARDSON_STICKER_DEALER, ''), 'data:image/png;base64,bG9nbw==', 'data:image/png;base64,cG93ZXJlZA==', stickerStyleForDealer(RICHARDSON_STICKER_DEALER));
    expect(t.backgroundPhoto).toBe(false);
    expect(t.logo).toBe('data:image/png;base64,bG9nbw==');
    expect(t.poweredLogo).toBe('data:image/png;base64,cG93ZXJlZA==');
    expect(t.accent).toBe('blue');
    expect(t.elements?.find(e => e.id === 'stock-number')?.field).toBe('stock_number');
    expect(t.elements?.find(e => e.id === 'cta')?.text).toBe('Scan to Talk to D.A.I.V.E.');
    expect(t.elements?.find(e => e.id === 'footer')?.text).toBe('Powered by DealerIQ');
    expect(t.elements?.some(e => e.type === 'photo' || e.field === 'price')).toBe(false);
    expect(t.elements?.filter(e => e.type === 'qr')).toHaveLength(1);
    expect(validateDesign(t)).toEqual([]);
    expect(isVehicleSticker(t)).toBe(true);
    const other = vehicleSticker(101.6, 84.666, 'Other dealer');
    expect(other.backgroundPhoto).toBe(true);
    expect(other.stickerStyle).toBeUndefined();
  });
  it('keeps a square QR at least 20 mm and fits every existing sheet preset', () => {
    for (const stock of AVERY_PRESETS) {
      const showcase = vehicleSticker(stock.labelW, stock.labelH, 'Highline Motors', undefined, undefined, 'hiline-showcase');
      expect(validateDesign(showcase)).toEqual([]);
      expect(validateLayout(presetLayout(stock), showcase)).toEqual([]);
      expect(isVehicleSticker(showcase)).toBe(true);
      const clayCooley = vehicleSticker(stock.labelW, stock.labelH, 'Clay Cooley VW of Richardson', undefined, undefined, 'clay-cooley-reference');
      expect(validateDesign(clayCooley)).toEqual([]);
      expect(validateLayout(presetLayout(stock), clayCooley)).toEqual([]);
      expect(isVehicleSticker(clayCooley)).toBe(true);
      const t = vehicleSticker(stock.labelW, stock.labelH);
      expect(validateDesign(t)).toEqual([]);
      expect(validateLayout(presetLayout(stock), t)).toEqual([]);
      expect(t.qrSize).toBeGreaterThanOrEqual(20);
      const q = t.elements?.find(e => e.type === 'qr');
      expect(q?.w).toBe(q?.h);
      expect(paginate(Array.from({ length: 8 }, (_, i) => i), t, presetLayout(stock)).flat()).toHaveLength(8);
    }
  });
  it('accepts only unchanged built-in art, not arbitrary studio edits', () => {
    const t = vehicleSticker();
    expect(isVehicleSticker(t)).toBe(true);
    expect(isVehicleSticker(Object.fromEntries(Object.entries(t).reverse()) as typeof t)).toBe(true);
    expect(isVehicleSticker({ ...t, accent: 'red' })).toBe(false);
    expect(isVehicleSticker({ ...t, qrSize: 10 })).toBe(false);
  });
  it('never substitutes the built-in preset for missing destination authorization', () => {
    const stock = AVERY_PRESETS.find(p => p.id === '94215');
    if (!stock) throw Error('Required existing stock missing');
    const blockers = stickerBlockers({ dealer: HILINE_STICKER_DEALER, config: vehicleSticker(), layout: presetLayout(stock), version: null, connection: null, selected: ['vehicle'], destinations: [], editable: true });
    expect(blockers.filter(b => b.setup === 'templates')).toHaveLength(0);
    expect(blockers.filter(b => b.setup === 'connection')).toHaveLength(2);
  });
});