import {describe,it,expect} from 'vitest';
import {STICKER_STYLES,stickerPreset,stickerSheet,hilinePriceSticker,hilineStickerVariants,stickerTemplateChoices,clayCooleyStickerVariants} from './sticker-presets';
import {HILINE_STICKER_DEALER,RICHARDSON_STICKER_DEALER} from './vehicle-sticker';
import {validateDesign,validateLayout} from './model';
describe('reference-inspired sticker layouts',()=>{
 it('limits HiLine branding to its confirmed tenant',()=>{expect(hilinePriceSticker('other-store')).toBeNull();const t=hilinePriceSticker(HILINE_STICKER_DEALER);expect(t?.dealerDisplayName).toBe('Highline Motors');expect(stickerPreset('price-details').dealerDisplayName).toBeUndefined();});
 it('branded photo layout excludes price, retains vehicle-bound QR and fits the existing sheet',()=>{const t=hilinePriceSticker(HILINE_STICKER_DEALER,'data:image/png;base64,bG9nbw==','data:image/png;base64,cG93ZXJlZA==');if(!t)throw Error('HiLine template missing');expect(t.logo).toBe('data:image/png;base64,bG9nbw==');expect(t.poweredLogo).toBe('data:image/png;base64,cG93ZXJlZA==');expect(t.elements?.filter(e=>e.field==='price')).toHaveLength(0);expect(t.fields).not.toContain('price');expect(t.elements?.filter(e=>e.type==='qr')).toHaveLength(1);expect(validateDesign(t)).toEqual([]);expect(validateLayout(stickerSheet,t)).toEqual([]);});
 it('all starter layouts preserve the QR quiet area and fit their sheet',()=>{for(const style of STICKER_STYLES){const t=stickerPreset(style);expect(validateDesign(t)).toEqual([]);expect(validateLayout(stickerSheet,t)).toEqual([]);}});
 it('price-free styles do not insert prices and price details bind current vehicle price',()=>{expect(stickerPreset('photo-showcase').elements?.some(e=>e.field==='price')).toBe(false);expect(stickerPreset('photo-background').elements?.some(e=>e.field==='price')).toBe(false);expect(stickerPreset('price-details').elements?.filter(e=>e.field==='price')).toHaveLength(1);});
 it('lists one HiLine design only for HiLine',()=>{expect(hilineStickerVariants('other-store')).toEqual([]);const v=hilineStickerVariants(HILINE_STICKER_DEALER);expect(v).toHaveLength(1);expect(v[0]?.template.elements?.some(e=>e.field==='stock_number')).toBe(true);expect(v[0]?.template.elements?.some(e=>e.field==='price')).toBe(false);});
 it('offers Richardson exactly three logo-first standard choices',()=>{
  const choices=stickerTemplateChoices(RICHARDSON_STICKER_DEALER,'data:image/png;base64,bG9nbw==','data:image/png;base64,cG93ZXJlZA==');
  expect(choices.map(c=>c.name)).toEqual(['Car behind QR','Car above QR','Plain']);
  expect(choices).toHaveLength(3);
  for(const choice of choices){
   expect(choice.template.dealerDisplayName).toBe('Clay Cooley VW of Richardson');
   expect(choice.template.logo).toBe('data:image/png;base64,bG9nbw==');
   expect(choice.template.accent).toBe('blue');
   expect(choice.template.elements?.some(e=>e.field==='price')).toBe(false);
   expect(choice.template.elements?.filter(e=>e.type==='qr')).toHaveLength(1);
   expect(validateDesign(choice.template)).toEqual([]);
   expect(validateLayout(choice.layout,choice.template)).toEqual([]);
  }
  expect(choices[0]?.template.backgroundPhoto).toBe(true);
  expect(choices[0]?.template.elements?.some(e=>e.type==='photo')).toBe(false);
  expect(choices[1]?.template.backgroundPhoto).toBe(false);
  expect(choices[1]?.template.elements?.some(e=>e.type==='photo')).toBe(true);
  expect(choices[2]?.template.backgroundPhoto).toBe(false);
  expect(choices[2]?.template.elements?.some(e=>e.type==='photo')).toBe(false);
  expect(clayCooleyStickerVariants()).toHaveLength(3);
  expect(stickerTemplateChoices('other-store')).toHaveLength(3);
 });
});
