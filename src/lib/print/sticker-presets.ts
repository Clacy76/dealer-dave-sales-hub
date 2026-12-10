import { syncQr, type Template, type DesignElement, type Layout } from './model';
import { HILINE_STICKER_DEALER, RICHARDSON_STICKER_DEALER, stickerDealerName, vehicleSticker } from './vehicle-sticker';
import { AVERY_PRESETS, presetLayout } from './avery';
export const STICKER_STYLES = ['photo-background', 'photo-showcase', 'price-details'] as const;
export type StickerStyle = typeof STICKER_STYLES[number];
export const STYLE_NAMES: Record<StickerStyle, string> = { 'photo-background': 'Photo background', 'photo-showcase': 'Vehicle showcase', 'price-details': 'Photo + price details' };
export const stickerSheet: Layout = { rows: 2, columns: 2, marginX: 3, marginY: 10, gapX: 6.7, gapY: 5, start: 1 };
export const HILINE_PRICE_STICKER_NAME = 'HiLine Motors · Photo details';
/** Branding is limited to the confirmed tenant; existing starter layouts remain unchanged. */
type HilineOptions = { price: boolean; bigScan: boolean; stock: boolean };
function hilineSticker(dealer: string, o: HilineOptions, logo?: string, poweredLogo?: string): Template | null {
 if (dealer !== HILINE_STICKER_DEALER) return null;
 const t = stickerPreset('price-details');
 const elements = t.elements?.filter(e => e.id !== 'logo' && (o.price || e.field !== 'price')).map(e => {
  if(e.id === 'dealer')return { ...e, y: 5, h: 21 };
  if(o.stock && e.id === 'photo')return { ...e, y: 33, h: 30 };
  if(o.bigScan && e.id === 'cta-band')return { ...e, id: 'hiline-cta-band', y: 113.5, h: 8.5 };
  if(o.bigScan && e.id === 'cta')return { ...e, y: 114.75, h: 6, fontSize: 14 };
  return e;
 }) ?? [];
 if(o.stock)elements.push({ id: 'stock-number', type: 'field', x: 5, y: 27, w: 91.6, h: 5, field: 'stock_number', fontSize: 10, bold: true, align: 'center' });
 return { ...t, dealerDisplayName: stickerDealerName(dealer, ''), ...(logo ? { logo } : {}), ...(poweredLogo ? { poweredLogo } : {}), elements };
}
/** Current HiLine default: stock number, big scan message, no price. */
export function hilinePriceSticker(dealer: string, logo?: string, poweredLogo?: string): Template | null {
 return hilineSticker(dealer, { price: false, bigScan: true, stock: true }, logo, poweredLogo);
}
/** One entry per distinct HiLine design; the owner does not want near-duplicate versions listed. */
export function hilineStickerVariants(dealer: string, logo?: string, poweredLogo?: string): { id: string; name: string; note: string; template: Template }[] {
 const template = hilinePriceSticker(dealer, logo, poweredLogo);
 return template ? [{ id: 'hiline-price', name: HILINE_PRICE_STICKER_NAME, note: 'Stock number · big scan message · no price', template }] : [];
}
export type StickerTemplateChoice = { id: string; name: string; note: string; template: Template; layout: Layout };
/** Richardson's owner-selected standard set: same stock and verified QR pipeline, three photo placements. */
export function clayCooleyStickerVariants(logo?: string, poweredLogo?: string): StickerTemplateChoice[] {
 const stock = AVERY_PRESETS.find(p => p.id === '94215');
 if (!stock) return [];
 const layout = presetLayout(stock);
 const template = (stickerStyle: NonNullable<Template['stickerStyle']>) => vehicleSticker(stock.labelW, stock.labelH, stickerDealerName(RICHARDSON_STICKER_DEALER, ''), logo, poweredLogo, stickerStyle);
 return [
  { id: 'clay-cooley-photo-behind', name: 'Car behind QR', note: 'Dealership logo · vehicle photo behind the QR', template: template('clay-cooley-photo-behind'), layout },
  { id: 'clay-cooley-photo-above', name: 'Car above QR', note: 'Dealership logo · vehicle photo above the QR', template: template('clay-cooley-photo-above'), layout },
  { id: 'clay-cooley-plain', name: 'Plain', note: 'Dealership logo · no vehicle photo', template: template('clay-cooley-reference'), layout },
 ];
}
export function stickerTemplateChoices(dealer: string, logo?: string, poweredLogo?: string): StickerTemplateChoice[] {
 if (dealer === RICHARDSON_STICKER_DEALER) return clayCooleyStickerVariants(logo, poweredLogo);
 return [
  ...hilineStickerVariants(dealer, logo, poweredLogo).map(choice => ({ ...choice, layout: stickerSheet })),
  ...STICKER_STYLES.map(style => ({ id: style, name: STYLE_NAMES[style], note: '', template: stickerPreset(style), layout: stickerSheet })),
 ];
}
export function stickerPreset(style: StickerStyle): Template {
 const e=(id:string,type:DesignElement['type'],x:number,y:number,w:number,h:number,extra:Partial<DesignElement>={}):DesignElement=>({id,type,x,y,w,h,...extra});
 const elements:DesignElement[]=[e('top','bar',0,0,101.6,2),e('logo','logo',8,5,85.6,12),e('dealer','dealer',5,19,91.6,7,{fontSize:12,bold:true,align:'center'})];
 if(style!=='photo-background')elements.push(e('photo','photo',5,28,91.6,35));
 elements.push(e('qr','qr',32.8,style==='photo-background'?33:65,36,36));
 const y=style==='photo-background'?76:103;
 elements.push(e('title','title',5,y,91.6,10,{fontSize:10,bold:true,align:'center'}));
 if(style==='price-details')elements.push(e('price','field',5,113,91.6,5,{field:'price',fontSize:10,bold:true,align:'center',ink:'accent'}));
 const ctaY=style==='price-details'?119:style==='photo-background'?91:114;
 elements.push(e('cta-band','bar',5,ctaY,91.6,style==='price-details'?4:6),e('cta','text',6,ctaY+0.5,89.6,style==='price-details'?3:5,{text:'Scan Here to Speak to D.A.I.V.E.',fontSize:style==='price-details'?6:9,bold:true,align:'center',ink:'paper'}));
 elements.push(e('footer','text',5,122.5,91.6,2.5,{text:'Powered by DealerIQ',fontSize:5,align:'center'}));
 return syncQr({kind:'sticker',width:101.6,height:127,qrSize:36,qrX:32.8,qrY:33,textX:5,textY:76,textWidth:20,font:'Barlow',fontSize:10,accent:'blue',cta:'Scan Here to Speak to D.A.I.V.E.',fields:[],elements,safeInset:2,bleed:0,backgroundPhoto:style==='photo-background'});
}
