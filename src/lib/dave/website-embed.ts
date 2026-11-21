export const HILINE_WEBSITE_ORIGIN='https://www.hilinemotorsinc.com';
export const HILINE_EMBED_SIGN='8024f169ea109987e14907f0eb65a5a2';
export const HILINE_EMBED_DEALER='18e41ad9-fe06-407b-9533-d02c7c1830b9';
export const HILINE_CHAT_URL=`https://newlook.dealeriq.co/talk/${HILINE_EMBED_SIGN}?src=website`;
/** Reviewed website embeds: one exact https origin, dealership and showroom sign per entry. Adding a dealer needs a code-reviewed entry; this list never authorizes data access. */
export type WebsiteEmbed={slug:string;dealer:string;dealerName:string;origin:string;sign:string};
export const WEBSITE_EMBEDS:readonly WebsiteEmbed[]=[{slug:'hiline',dealer:HILINE_EMBED_DEALER,dealerName:'Hi Line Motors',origin:HILINE_WEBSITE_ORIGIN,sign:HILINE_EMBED_SIGN}];
export const websiteEmbed=(slug:string)=>WEBSITE_EMBEDS.find(e=>e.slug===slug)??null;
export const embedForOrigin=(origin:string)=>WEBSITE_EMBEDS.find(e=>e.origin===origin)??null;
/** Standalone links opened from a reviewed website carry ?src=website; anything else is a QR scan. */
export const websiteEntry=(src:unknown):'website'|'qr'=>src==='website'?'website':'qr';
export function websiteVin(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const vin=value.trim().toUpperCase();return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin)?vin:null;
}
export function trustedWebsiteMessage(origin:string,data:unknown):{vin:string|null}|null{
 const embed=embedForOrigin(origin);if(!embed||!data||typeof data!=='object')return null;
 const d=data as Record<string,unknown>;
 if(d['type']!=='dealeriq:website-context'||d['dealer']!==embed.dealer)return null;
 return {vin:websiteVin(d['vin'])};
}