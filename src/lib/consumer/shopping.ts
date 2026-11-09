import { z } from 'zod';

export const vehicleSchema = z.object({
  id: z.string().max(80), vin: z.string().max(17), year: z.string().max(4), make: z.string().max(80), model: z.string().max(80), trim: z.string().max(120),
  msrp: z.string().max(30), price: z.string().max(30), addendum: z.string().max(30), options: z.string().max(3000),
  source: z.enum(['manual', 'vin', 'sticker', 'listing', 'qr']), sourceDetail: z.string().max(2000), warnings: z.array(z.string().max(300)).max(30), confirmed: z.boolean(),
});
export type ShoppingCar = z.infer<typeof vehicleSchema>;
export const emptyCar = (): ShoppingCar => ({id:'',vin:'',year:'',make:'',model:'',trim:'',msrp:'',price:'',addendum:'',options:'',source:'manual',sourceDetail:'Entered by shopper',warnings:[],confirmed:false});
export const shoppingSchema = z.object({cars:z.array(vehicleSchema).max(50), preferences:z.string().max(2000)});
export const storageKey = (principal: string | null) => `dealeriq.consumer.v1.${principal ?? 'guest'}`;
export function readShopping(raw: string | null) { try { return shoppingSchema.parse(JSON.parse(raw ?? '{}')); } catch { return {cars:[],preferences:''}; } }
export function validVin(value:string) { return /^[A-HJ-NPR-Z0-9]{17}$/.test(value.trim().toUpperCase()); }
export function scanInput(value:string): {kind:'vin'|'url';value:string} {
  const clean=value.trim(); const vin=clean.replace(/^VIN[:\s]*/i,'').toUpperCase();
  if(validVin(vin))return {kind:'vin',value:vin};
  let url: URL;
  try { url=new URL(clean); } catch { throw new Error('Enter a 17-character VIN or a public http(s) vehicle listing URL.'); }
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Error('Use a vehicle VIN or a public http(s) listing URL.');
  const host=url.hostname.toLowerCase();
  if(!host.includes('.')||host==='localhost'||host.endsWith('.local')||host.endsWith('.internal')||host.endsWith('.localhost')||host.includes(':')||/^\d+(\.\d+){3}$/.test(host))throw new Error('Private and internal addresses are not supported.');
  return {kind:'url',value:url.href};
}
export function decodeSpecs(rows:{Variable:string;Value:string|null}[],vin:string):ShoppingCar {
  const get=(key:string)=>rows.find(r=>r.Variable===key)?.Value?.trim()??'';
  return {...emptyCar(),vin,year:get('Model Year'),make:get('Make'),model:get('Model'),trim:get('Trim'),source:'vin',sourceDetail:'NHTSA vPIC VIN decode — generic manufacturer specifications',warnings:['VIN decoding does not verify installed options, condition, price or availability.',...(get('Error Code') && get('Error Code')!=='0' ? [get('Error Text')||'VIN lookup reported incomplete information.']:[])]};
}
export function stickerFields(raw:string) {
  const json=JSON.parse(raw.replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,''));
  return z.object({vin:z.string().max(17).nullable(),year:z.string().max(4).nullable(),make:z.string().max(80).nullable(),model:z.string().max(80).nullable(),trim:z.string().max(120).nullable(),msrp:z.string().max(30).nullable(),price:z.string().max(30).nullable(),addendum:z.string().max(30).nullable(),options:z.string().max(3000).nullable(),warnings:z.array(z.string().max(300)).max(30)}).parse(json);
}
export function groundedReply(cars:ShoppingCar[],question:string,preferences:string) {
  const confirmed=cars.filter(c=>c.confirmed);
  if(!confirmed.length)return 'Add a car and confirm its details first. I can then compare what you supplied without guessing price or installed options.';
  if(/approv|credit|apr|interest|payment/i.test(question))return 'I cannot approve financing or assign an APR. A lender must confirm eligibility; taxes, fees, rate and term are needed for a payment estimate.';
  const facts=confirmed.map(c=>`${[c.year,c.make,c.model,c.trim].filter(Boolean).join(' ')||c.vin||'Saved car'}: MSRP ${c.msrp||'unknown'}; dealer asking price ${c.price||'unknown'}; addendum ${c.addendum||'unknown'}. Shopper-confirmed options: ${c.options||'unknown'}. Source: ${c.sourceDetail}.`).join('\n\n');
  return `${facts}\n\n${preferences?`Your priorities: ${preferences}. `:''}MSRP is the manufacturer sticker amount, not necessarily the dealer's asking price; addendum charges are separate and may include products or markup. Confirm an itemized out-the-door price and installed packages with the seller. Condition, inspection and availability remain unverified.`;
}