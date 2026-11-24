export const HILINE_WEBSITE_ORIGIN='https://www.hilinemotorsinc.com';
export const HILINE_EMBED_SIGN='8024f169ea109987e14907f0eb65a5a2';
export const HILINE_EMBED_DEALER='18e41ad9-fe06-407b-9533-d02c7c1830b9';
export const HILINE_CHAT_URL=`https://newlook.dealeriq.co/talk/${HILINE_EMBED_SIGN}?src=website`;
/** Reviewed website embeds: exact https origin(s), one dealership + showroom sign per rooftop. Adding a store is a code-reviewed entry; this list never authorizes data access (the database still checks sign, tenant and identity). */
export type ChatLanguage='en'|'es';
export type WebsiteEmbed={slug:string;dealer:string;dealerName:string;origins:readonly string[];sign:string;languages:readonly ChatLanguage[];brand?:{primary?:string};
 /** Legacy: the only store whose database intake (phone + consent + linked lead) exists. Others use the standard verified sign chat. */
 intake?:'hiline'};
export const WEBSITE_EMBEDS:readonly WebsiteEmbed[]=[{slug:'hiline',dealer:HILINE_EMBED_DEALER,dealerName:'Hi Line Motors',origins:[HILINE_WEBSITE_ORIGIN],sign:HILINE_EMBED_SIGN,languages:['en','es'],intake:'hiline'}];
const validOrigin=(o:string)=>{try{const u=new URL(o);return u.protocol==='https:'&&u.origin===o&&/^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/.test(o);}catch{return false;}};
/** Rejects unsafe or ambiguous config: http/wildcard origins, duplicate slugs/signs, or one sign shared across dealers. */
export function validateEmbeds(list:readonly WebsiteEmbed[]):string[]{
 const errors:string[]=[];const slugs=new Set<string>(),signs=new Set<string>();
 for(const e of list){
  if(!/^[a-z0-9-]{2,40}$/.test(e.slug))errors.push(`${e.slug}: bad slug`);
  if(slugs.has(e.slug))errors.push(`${e.slug}: duplicate slug`);slugs.add(e.slug);
  if(signs.has(e.sign))errors.push(`${e.slug}: sign used twice`);signs.add(e.sign);
  if(!/^[a-f0-9]{32}$/.test(e.sign))errors.push(`${e.slug}: bad sign`);
  if(!e.origins.length||!e.origins.every(validOrigin))errors.push(`${e.slug}: origins must be exact https origins`);
  if(!e.languages.includes('en'))errors.push(`${e.slug}: English required`);
 }
 return errors;
}
export const websiteEmbed=(slug:string,list:readonly WebsiteEmbed[]=WEBSITE_EMBEDS)=>list.find(e=>e.slug===slug)??null;
export const embedForSign=(sign:string,list:readonly WebsiteEmbed[]=WEBSITE_EMBEDS)=>list.find(e=>e.sign===sign)??null;
/** First reviewed embed for an origin (legacy single-store callers). */
export const embedForOrigin=(origin:string,list:readonly WebsiteEmbed[]=WEBSITE_EMBEDS)=>list.find(e=>e.origins.includes(origin))??null;
/** Exact rooftop on an origin: a group website may host several stores, each still bound to its own dealer/sign. */
export const embedForOriginDealer=(origin:string,dealer:unknown,list:readonly WebsiteEmbed[]=WEBSITE_EMBEDS)=>list.find(e=>e.origins.includes(origin)&&e.dealer===dealer)??null;
export const embedChatUrl=(e:WebsiteEmbed,chatOrigin='https://newlook.dealeriq.co')=>`${chatOrigin}/talk/${e.sign}?src=website`;
/** Standalone links opened from a reviewed website carry ?src=website; anything else is a QR scan. */
export const websiteEntry=(src:unknown):'website'|'qr'=>src==='website'?'website':'qr';
export function websiteVin(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const vin=value.trim().toUpperCase();return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin)?vin:null;
}
/** Accepts context only from this embed's own origin(s) and dealer; a sibling rooftop or other site is rejected. */
export function trustedWebsiteMessage(origin:string,data:unknown,slug='hiline',list:readonly WebsiteEmbed[]=WEBSITE_EMBEDS):{vin:string|null}|null{
 const embed=websiteEmbed(slug,list);if(!embed||!embed.origins.includes(origin)||!data||typeof data!=='object')return null;
 const d=data as Record<string,unknown>;
 if(d['type']!=='dealeriq:website-context'||d['dealer']!==embed.dealer)return null;
 return {vin:websiteVin(d['vin'])};
}
