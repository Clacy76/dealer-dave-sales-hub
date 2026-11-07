import {describe,it,expect} from 'vitest';
import {STICKER_STYLES,stickerPreset,stickerSheet} from './sticker-presets';
import {validateDesign,validateLayout} from './model';
describe('reference-inspired sticker layouts',()=>{
 it('all starter layouts preserve the QR quiet area and fit their sheet',()=>{for(const style of STICKER_STYLES){const t=stickerPreset(style);expect(validateDesign(t)).toEqual([]);expect(validateLayout(stickerSheet,t)).toEqual([]);}});
 it('price-free styles do not insert prices and price details bind current vehicle price',()=>{expect(stickerPreset('photo-showcase').elements?.some(e=>e.field==='price')).toBe(false);expect(stickerPreset('photo-background').elements?.some(e=>e.field==='price')).toBe(false);expect(stickerPreset('price-details').elements?.filter(e=>e.field==='price')).toHaveLength(1);});
});