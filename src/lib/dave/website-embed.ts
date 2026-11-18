export const HILINE_WEBSITE_ORIGIN='https://www.hilinemotorsinc.com';
export const HILINE_EMBED_SIGN='8024f169ea109987e14907f0eb65a5a2';
export const HILINE_EMBED_DEALER='18e41ad9-fe06-407b-9533-d02c7c1830b9';
export const HILINE_CHAT_URL=`https://newlook.dealeriq.co/talk/${HILINE_EMBED_SIGN}`;
export function websiteVin(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const vin=value.trim().toUpperCase();return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin)?vin:null;
}
export function trustedWebsiteMessage(origin:string,data:unknown):{vin:string|null}|null{
 if(origin!==HILINE_WEBSITE_ORIGIN||!data||typeof data!=='object')return null;
 const d=data as Record<string,unknown>;
 if(d['type']!=='dealeriq:website-context'||d['dealer']!==HILINE_EMBED_DEALER)return null;
 return {vin:websiteVin(d['vin'])};
}