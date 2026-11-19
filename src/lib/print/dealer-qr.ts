import {assistantDisplayName} from '../assistant-brand';
import {signPreset,type SignDesign} from './signage';
export const PRODUCTION_ORIGIN='https://newlook.dealeriq.co';
export type DealerQrKind='showroom'|'service';
export const DEALER_QR_KINDS:Record<DealerQrKind,{name:string;placement:string;label:string}>={
 showroom:{name:'Showroom Dave',placement:'Showroom',label:'Showroom / entrance'},
 service:{name:'Service Lounge Dave',placement:'Service lounge',label:'Service lounge'},
};
/** Default sign for a dealership-wide assistant QR; text is always editable afterwards. */
export function dealerQrDesign(kind:DealerQrKind,dealer:string,assistant:string):SignDesign{
 const a=assistantDisplayName(assistant).slice(0,40);
 return {...signPreset(0,dealer||'Your dealership'),headline:`Scan to talk to ${a}`,cta:kind==='service'?`While you wait, ask ${a} about our inventory. No app or login needed.`:`Tell ${a} what you need and browse our cars. No app or login needed.`};
}
/** Only an https, non-preview, non-localhost origin may be printed. */
export function printableOrigin(origin:string|null|undefined):string|null{
 if(!origin)return null;let u:URL;try{u=new URL(origin);}catch{return null;}
 if(u.protocol!=='https:'||u.pathname.replace(/\/$/,'')!==''||u.search||u.hash)return null;
 const h=u.hostname;if(h==='localhost'||/^[\d.]+$/.test(h)||h.startsWith('id-preview--')||h.includes('lovableproject.com')||/preview/i.test(h))return null;
 return u.origin;
}
export const dealerQrUrl=(origin:string,token:string)=>`${origin}/g/${token}`;
