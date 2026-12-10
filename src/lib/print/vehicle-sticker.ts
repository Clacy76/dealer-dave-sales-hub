import { syncQr, type Template, type DesignElement } from './model';
export const VEHICLE_STICKER_NAME = 'Vehicle QR Sticker';
export const HILINE_STICKER_DEALER = '18e41ad9-fe06-407b-9533-d02c7c1830b9';
export const RICHARDSON_STICKER_DEALER = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
export const CLAY_COOLEY_STICKER_NAME = 'Clay Cooley · Plain';
export const stickerDealerName = (dealer: string, name: string) => dealer === HILINE_STICKER_DEALER ? 'Highline Motors' : dealer === RICHARDSON_STICKER_DEALER ? 'Clay Cooley VW of Richardson' : name;
export const stickerStyleForDealer = (dealer: string): Template['stickerStyle'] => dealer === HILINE_STICKER_DEALER ? 'hiline-showcase' : dealer === RICHARDSON_STICKER_DEALER ? 'clay-cooley-reference' : undefined;
export const vehicleStickerName = (dealer: string) => dealer === RICHARDSON_STICKER_DEALER ? CLAY_COOLEY_STICKER_NAME : VEHICLE_STICKER_NAME;
/** Database JSON objects may reorder keys; arrays retain their design order. */
export function stablePrintJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stablePrintJson).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${JSON.stringify(k)}:${stablePrintJson(v)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
/** Stock-sized built-in art; snapshots keep the ordinary verified print pipeline. */
export function vehicleSticker(width = 101.6, height = 84.666, dealerName = '', logo?: string, poweredLogo?: string, stickerStyle?: Template['stickerStyle']): Template {
  const small = height < 45;
  const showcase = stickerStyle === 'hiline-showcase' && !small;
  const photoBehind = stickerStyle === 'clay-cooley-photo-behind' && !small;
  const photoAbove = stickerStyle === 'clay-cooley-photo-above' && !small;
  const clayCooley = !small && (stickerStyle === 'clay-cooley-reference' || photoBehind || photoAbove);
  const q = Math.floor(Math.max(20, Math.min(48, width * (small ? 0.35 : 0.48), height * (small ? 0.8 : photoAbove ? 0.31 : showcase ? 0.34 : 0.46))) * 10) / 10;
  const x = small ? width - q - 2 : (width - q) / 2;
  const y = small ? (height - q) / 2 : photoAbove ? height * 0.405 : showcase ? Math.min(height * 0.29, height * 0.65 - q - 1) : height * 0.23;
  const tw = small ? x - 4 : width - 10;
  const el = (id: string, type: DesignElement['type'], ex: number, ey: number, w: number, h: number, extra: Partial<DesignElement> = {}): DesignElement => ({ id, type, x: ex, y: ey, w, h, ...extra });
  const dealerHeight = small ? height * 0.23 : photoAbove ? 8.5 : Math.max(3, Math.min(height * (showcase ? 0.23 : 0.14), y - 9));
  const titleY = height * (small ? 0.31 : photoAbove ? 0.72 : showcase ? 0.65 : 0.73);
  const ctaY = height * (small ? 0.62 : photoAbove ? 0.82 : showcase ? 0.76 : 0.85);
  const elements = [
    el('dealer', 'dealer', small ? 2 : 5, small ? 2 : 3, tw, dealerHeight, { fontSize: small ? 8 : 22, bold: true, align: 'center' }),
    ...(photoAbove ? [el('vehicle-photo-above', 'photo', 8, 12.5, width - 16, 16)] : []),
    el('qr', 'qr', x, y, q, q),
    el('stock-number', 'field', small ? 2 : 5, small ? height * 0.47 : y - 5.5, tw, small ? height * 0.12 : 4.5, { field: 'stock_number', fontSize: small ? 6 : 10, bold: true, align: 'center' }),
    el('title', 'title', small ? 2 : 5, titleY, tw, small ? height * 0.15 : height * (photoAbove ? 0.09 : 0.10), { fontSize: small ? 7 : 16, bold: true, align: 'center' }),
    el('vehicle-cta-band', 'bar', small ? 2 : 5, ctaY, tw, height * (small ? 0.15 : showcase ? 0.12 : 0.075)),
    el('cta', 'text', small ? 2 : 5, ctaY, tw, height * (small ? 0.15 : showcase ? 0.12 : 0.075), { text: 'Scan to Talk to D.A.I.V.E.', fontSize: small ? 5 : 10, bold: true, align: 'center', ink: 'paper' }),
    el('footer', 'text', small ? 2 : 5, showcase ? height * 0.89 : height - 1.5 - Math.max(2, height * 0.03), tw, Math.max(2, height * (showcase ? 0.08 : 0.03)), { text: 'Powered by DealerIQ', fontSize: 5, align: 'center' }),
  ];
  return syncQr({ ...(stickerStyle ? { stickerStyle } : {}), kind: 'sticker', builtIn: 'vehicle-qr-v1', dealerDisplayName: dealerName, width, height, qrSize: q, qrX: x, qrY: y, textX: 2, textY: height * 0.73, textWidth: tw, font: 'Barlow', fontSize: 10, accent: 'blue', cta: 'Scan to Talk to D.A.I.V.E.', fields: [], elements, safeInset: 1, bleed: 0, backgroundPhoto: !small && (!clayCooley || photoBehind), ...(logo ? { logo } : {}), ...(poweredLogo ? { poweredLogo } : {}) });
}
/** Studio edits cease to be built-in. Saving/export remains subject to database authorization. */
export function isVehicleSticker(t: Template): boolean {
  if (t.builtIn !== 'vehicle-qr-v1') return false;
  const {sheet:_sheet,...design}=t as Template & {sheet?:unknown};
  return stablePrintJson(design) === stablePrintJson(vehicleSticker(t.width, t.height, t.dealerDisplayName, t.logo, t.poweredLogo, t.stickerStyle));
}
