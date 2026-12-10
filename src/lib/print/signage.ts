import { PDFDocument } from 'pdf-lib';
export const SIGN_SIZES = {
  letter: { label: 'Letter · 8.5 × 11 in', width: 8.5, height: 11 },
  tabloid: { label: '11 × 17 in', width: 11, height: 17 },
  poster: { label: '18 × 24 in', width: 18, height: 24 },
  large: { label: '24 × 36 in', width: 24, height: 36 },
} as const;
export type SignSize = keyof typeof SIGN_SIZES;
export type SignDesign = { size: SignSize; dealer: string; headline: string; cta: string; accent: 'blue'|'green'|'red'|'graphite'; background: string; logo: string; qrX: number; qrY: number; qrSize: number; layout?: 'clay-cooley-tabletop'|'clay-cooley-welcome-desk'; brandLogo?: string };
export const RICHARDSON_SIGNAGE_DEALER = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
export const CLAY_COOLEY_TABLETOP_NAME = 'Clay Cooley D.A.V.E. tabletop';
export const CLAY_COOLEY_WELCOME_DESK_NAME = 'Clay Cooley welcome desk';
/** The owner's supplied Richardson artwork spells the assistant name without the "I"; reproduce it exactly. */
export const CLAY_COOLEY_ASSISTANT_NAME = 'D.A.V.E.';
export const CLAY_COOLEY_TABLETOP_PROMPT = 'Ask D.A.V.E. about vehicles,\nfeatures and test drives.';
export const CLAY_COOLEY_TABLETOP_EXPLANATION = 'Dealership Automotive\nVirtual Expert';
export const CLAY_COOLEY_TABLETOP_CTA_LINES = 'SCAN TO\nTALK TO\nD.A.V.E.';
export const CLAY_COOLEY_WELCOME_HEADLINE = 'Meet D.A.V.E.';
/** Keep the owner-supplied Richardson spelling in saved designs and the editor: these layouts never show the "I". */
export function clayCooleySignText(s:SignDesign):SignDesign{
 if(!s.layout?.startsWith('clay-cooley-'))return s;
 const fix=(t:string)=>t.replace(/D\.A\.I\.V\.E\./g,CLAY_COOLEY_ASSISTANT_NAME);
 return {...s,dealer:fix(s.dealer),headline:fix(s.headline),cta:fix(s.cta)};
}
export const SIGN_PRESETS = [
  { name: 'Showroom welcome', headline: 'Welcome to our showroom', cta: 'Scan to connect with our team', kind: 'dave' },
  { name: 'Window inventory', headline: 'Find your next vehicle', cta: 'Scan to explore our inventory', kind: 'inventory' },
  { name: 'Test drive poster', headline: 'Ready for a closer look?', cta: 'Scan to request a test drive', kind: 'test-drive' },
  { name: 'Desk & counter', headline: 'Let’s stay connected', cta: 'Scan for your sales consultant', kind: 'card' },
  { name: 'Service signage', headline: 'Connect with our service team', cta: 'Scan for service information', kind: 'service' },
  { name: 'General promotion', headline: 'Discover what’s new', cta: 'Scan for details', kind: 'custom' },
] as const;
export function signPreset(index=0, dealer='Your dealership'): SignDesign {
  const p=SIGN_PRESETS[index]??SIGN_PRESETS[0];
  return {size:'letter',dealer,headline:p.headline,cta:p.cta,accent:index===4?'green':'blue',background:'',logo:'',qrX:35,qrY:67,qrSize:30};
}
/** Owner-supplied Richardson reference, rendered with the sign's real QR instead of its pictured sample. */
export function clayCooleyTabletopDesign(dealer='Clay Cooley Volkswagen of Richardson',brandLogo=''):SignDesign{
 return {size:'letter',dealer,headline:'Waiting on your car?',cta:'Scan to talk to D.A.V.E.',accent:'blue',background:'',logo:'',brandLogo,layout:'clay-cooley-tabletop',qrX:18,qrY:62,qrSize:21};
}
/** Second owner-supplied Richardson reference: welcome message and centered live QR. */
export function clayCooleyWelcomeDeskDesign(dealer='Clay Cooley Volkswagen of Richardson',brandLogo=''):SignDesign{
 return {size:'letter',dealer,headline:'Welcome to',cta:'Scan to start',accent:'blue',background:'',logo:'',brandLogo,layout:'clay-cooley-welcome-desk',qrX:36.5,qrY:62,qrSize:27};
}
export type SignTemplateChoice={name:string;headline:string;cta:string;kind:string;design:SignDesign};
export function signTemplates(dealerId:string,dealer='Your dealership',tabletopLogo=''):SignTemplateChoice[]{
 const standard=SIGN_PRESETS.map((p,index)=>({...p,design:signPreset(index,dealer)}));
 if(dealerId!==RICHARDSON_SIGNAGE_DEALER)return standard;
 return [
  {name:CLAY_COOLEY_TABLETOP_NAME,headline:'Waiting on your car?',cta:'Letter · dealership-wide D.A.V.E. QR',kind:'dave',design:clayCooleyTabletopDesign('Clay Cooley Volkswagen of Richardson',tabletopLogo)},
  {name:CLAY_COOLEY_WELCOME_DESK_NAME,headline:'Welcome to',cta:'Letter · centered QR · D.A.V.E. welcome',kind:'dave',design:clayCooleyWelcomeDeskDesign('Clay Cooley Volkswagen of Richardson',tabletopLogo)},
  ...standard,
 ];
}
export function signErrors(s:SignDesign):string[] {
  const e:string[]=[];
  if(!SIGN_SIZES[s.size])e.push('Choose a supported paper size.');
  if(!s.dealer.trim()||!s.headline.trim()||!s.cta.trim())e.push('Dealer, headline and CTA are required.');
  if(s.dealer.length>100||s.headline.length>180||s.cta.length>180)e.push('Shorten the sign text.');
  if(![s.qrX,s.qrY,s.qrSize].every(Number.isFinite)||s.qrSize<15||s.qrSize>40||s.qrX<3||s.qrY<62||s.qrX+s.qrSize>97||s.qrY+s.qrSize>97)e.push('Keep the square QR inside the lower safe area (3% margins).');
  const p=SIGN_SIZES[s.size];if(p&&s.qrSize/100*p.width*25.4<25)e.push('QR must be at least 25 mm wide.');
  return e;
}
export function approvedSignUrl(url:string, website:string, dealerOrigin='', externalDealer=''):boolean {
  try {const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||/[\\\s@]|%(2f|5c|2e|00|25)/i.test(url))return false;
    if(!/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/i.test(u.hostname)||/(localhost|\.local|\.invalid|\.test|\.internal)$/i.test(u.hostname))return false;
    return u.origin===website.replace(/\/$/,'')||(u.origin===dealerOrigin&&Boolean(externalDealer)&&u.pathname.includes(`/${externalDealer}/`));
  }catch{return false;}
}
export function signPermissions(roles:string[]){return {edit:roles.some(r=>['owner','sales_manager','inventory_staff'].includes(r)),approve:roles.some(r=>['owner','sales_manager'].includes(r)),origin:roles.includes('owner')};}
export async function signPdf(png:string,size:SignSize,title:string){const p=SIGN_SIZES[size];const doc=await PDFDocument.create();const page=doc.addPage([p.width*72,p.height*72]);const image=await doc.embedPng(png);page.drawImage(image,{x:0,y:0,width:p.width*72,height:p.height*72});doc.setTitle(title);doc.setSubject('300 DPI. Print at Actual size / 100%. Margins are inside the page.');return doc.save();}
