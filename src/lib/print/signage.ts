import { PDFDocument } from 'pdf-lib';
export const SIGN_SIZES = {
  letter: { label: 'Letter · 8.5 × 11 in', width: 8.5, height: 11 },
  tabloid: { label: '11 × 17 in', width: 11, height: 17 },
  poster: { label: '18 × 24 in', width: 18, height: 24 },
  large: { label: '24 × 36 in', width: 24, height: 36 },
} as const;
export type SignSize = keyof typeof SIGN_SIZES;
/** Extra papers offered only to the layouts in SERVICE_SIGN_LAYOUTS. Saved signs keep a standard `size` beside `paper`, so the generic size choices and the stored size contract stay as they were. */
export const SIGN_PAPERS = { 'five-by-seven': { label: '5 × 7 in', width: 5, height: 7 } } as const;
export type SignPaper = keyof typeof SIGN_PAPERS;
export type SignLayout = 'clay-cooley-tabletop'|'clay-cooley-welcome-desk'|'clay-cooley-service-lounge'|'clay-cooley-service-check-in';
export type SignDesign = { size: SignSize; dealer: string; headline: string; cta: string; accent: 'blue'|'green'|'red'|'graphite'; background: string; logo: string; qrX: number; qrY: number; qrSize: number; layout?: SignLayout; brandLogo?: string; paper?: SignPaper };
export const RICHARDSON_SIGNAGE_DEALER = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
export const CLAY_COOLEY_TABLETOP_NAME = 'Clay Cooley D.A.V.E. tabletop';
export const CLAY_COOLEY_WELCOME_DESK_NAME = 'Clay Cooley welcome desk';
/** The owner's supplied Richardson artwork spells the assistant name without the "I"; reproduce it exactly. */
export const CLAY_COOLEY_ASSISTANT_NAME = 'D.A.V.E.';
export const CLAY_COOLEY_TABLETOP_PROMPT = 'Ask D.A.V.E. about vehicles,\nfeatures and test drives.';
export const CLAY_COOLEY_TABLETOP_EXPLANATION = 'Dealership Automotive\nVirtual Expert';
export const CLAY_COOLEY_TABLETOP_CTA_LINES = 'SCAN TO\nTALK TO\nD.A.V.E.';
export const CLAY_COOLEY_WELCOME_HEADLINE = 'Meet D.A.V.E.';
/** Saved designs keep their stored wording; every sign shows and prints the current assistant name instead of the retired spelling. */
export function clayCooleySignText(s:SignDesign):SignDesign{
 const fix=(t:string)=>t.replace(/D\.A\.I\.V\.E\.?/g,CLAY_COOLEY_ASSISTANT_NAME);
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
/** Third and fourth owner-approved Richardson references: one shared service sign in two variants. */
export const CLAY_COOLEY_SERVICE_LOUNGE_NAME = 'Thinking about trading in?';
export const CLAY_COOLEY_SERVICE_CHECK_IN_NAME = 'Dropping off your car?';
export const CLAY_COOLEY_SERVICE_ASK = `Ask ${CLAY_COOLEY_ASSISTANT_NAME}`;
export const CLAY_COOLEY_SERVICE_COPY = 'Explore a trade and ask about current specials.';
export const CLAY_COOLEY_SERVICE_CTA = 'Scan to start';
export const SERVICE_SIGN_LAYOUTS = {
 'clay-cooley-service-lounge': { label: 'SERVICE LOUNGE', headline: CLAY_COOLEY_SERVICE_LOUNGE_NAME, lines: 'THINKING ABOUT\nTRADING IN?', placement: 'Service lounge tables' },
 'clay-cooley-service-check-in': { label: 'SERVICE CHECK-IN', headline: CLAY_COOLEY_SERVICE_CHECK_IN_NAME, lines: 'DROPPING OFF\nYOUR CAR?', placement: 'Service check-in' },
} as const;
export type ServiceSignLayout = keyof typeof SERVICE_SIGN_LAYOUTS;
export function serviceSignLayout(s:Pick<SignDesign,'layout'>):ServiceSignLayout|null{return s.layout&&s.layout in SERVICE_SIGN_LAYOUTS?s.layout as ServiceSignLayout:null;}
/** Vertical positions as fractions of page height (widths stay % of page width), shared by renderer, validation and tests so both sizes keep the same proportions. */
export const SERVICE_SIGN_GEOMETRY = { logoTop: .038, logoMaxHeight: .132, labelTop: .197, labelHeight: .032, headlineTops: [.242, .318], headlineHeight: .07, askTop: .397, askHeight: .052, navyEnd: .468, copyTop: .49, copyHeight: .088, testTop: .586, testHeight: .026, qrMinTop: .62, qrMaxBottom: .865, scanTop: .875, scanHeight: .036, dealerTops: [.916, .943], dealerHeight: .026 } as const;
function clayCooleyServiceDesign(layout:ServiceSignLayout,dealer:string,brandLogo:string,paper?:SignPaper):SignDesign{
 return {size:'letter',...(paper?{paper}:{}),dealer,headline:SERVICE_SIGN_LAYOUTS[layout].headline,cta:CLAY_COOLEY_SERVICE_CTA,accent:'blue',background:'',logo:'',brandLogo,layout,qrX:35,qrY:62.5,qrSize:30};
}
export function clayCooleyServiceLoungeDesign(dealer='Clay Cooley Volkswagen of Richardson',brandLogo=''):SignDesign{return clayCooleyServiceDesign('clay-cooley-service-lounge',dealer,brandLogo,'five-by-seven');}
export function clayCooleyServiceCheckInDesign(dealer='Clay Cooley Volkswagen of Richardson',brandLogo=''):SignDesign{return clayCooleyServiceDesign('clay-cooley-service-check-in',dealer,brandLogo);}
/** Printed page for a design: the layout-scoped paper when present, otherwise the standard size. */
export function signPaper(s:Pick<SignDesign,'size'|'paper'>):{label:string;width:number;height:number}{return (s.paper?SIGN_PAPERS[s.paper]:undefined)??SIGN_SIZES[s.size];}
/** Paper choices for the designer: the four standard sizes for every sign, plus 5 × 7 only on the Richardson service layouts. */
export function signPaperChoices(s:Pick<SignDesign,'layout'>):{value:string;label:string}[]{
 const standard=Object.entries(SIGN_SIZES).map(([value,p])=>({value,label:p.label}));
 return serviceSignLayout(s)?[...Object.entries(SIGN_PAPERS).map(([value,p])=>({value,label:p.label})),...standard]:standard;
}
export function withSignPaper(s:SignDesign,value:string):SignDesign{
 const {paper:_paper,...rest}=s;
 if(value in SIGN_PAPERS)return serviceSignLayout(s)?{...rest,size:'letter',paper:value as SignPaper}:s;
 return value in SIGN_SIZES?{...rest,size:value as SignSize}:s;
}
export type SignTemplateChoice={name:string;headline:string;cta:string;kind:string;design:SignDesign};
type TemplateDestination={id:string;kind:string;approved:boolean;internal_dave?:boolean|null};
/** What picking a gallery template pre-fills. Service signs start inactive on the approved dealership-wide D.A.V.E. destination; every other template keeps its original defaults. */
export function signTemplateDefaults(t:SignTemplateChoice,destinations:readonly TemplateDestination[]=[]):{placement:string;journey:'showroom'|'service';destination:string;active:boolean}{
 const service=serviceSignLayout(t.design);
 if(service)return {placement:SERVICE_SIGN_LAYOUTS[service].placement,journey:'service',destination:destinations.find(d=>d.kind==='dave'&&d.internal_dave===true&&d.approved)?.id??'',active:false};
 const destination=destinations.find(d=>d.kind===t.kind&&d.approved)?.id??'';
 return {placement:t.design.layout==='clay-cooley-tabletop'?'Tabletop / showroom':'Showroom',journey:'showroom',destination,active:Boolean(destination)};
}
export function signTemplates(dealerId:string,dealer='Your dealership',tabletopLogo=''):SignTemplateChoice[]{
 const standard=SIGN_PRESETS.map((p,index)=>({...p,design:signPreset(index,dealer)}));
 if(dealerId!==RICHARDSON_SIGNAGE_DEALER)return standard;
 return [
  {name:CLAY_COOLEY_TABLETOP_NAME,headline:'Waiting on your car?',cta:'Letter · dealership-wide D.A.V.E. QR',kind:'dave',design:clayCooleyTabletopDesign('Clay Cooley Volkswagen of Richardson',tabletopLogo)},
  {name:CLAY_COOLEY_WELCOME_DESK_NAME,headline:'Welcome to',cta:'Letter · centered QR · D.A.V.E. welcome',kind:'dave',design:clayCooleyWelcomeDeskDesign('Clay Cooley Volkswagen of Richardson',tabletopLogo)},
  {name:CLAY_COOLEY_SERVICE_LOUNGE_NAME,headline:CLAY_COOLEY_SERVICE_LOUNGE_NAME,cta:'5 × 7 · Service lounge tables · service D.A.V.E. QR',kind:'dave',design:clayCooleyServiceLoungeDesign('Clay Cooley Volkswagen of Richardson',tabletopLogo)},
  {name:CLAY_COOLEY_SERVICE_CHECK_IN_NAME,headline:CLAY_COOLEY_SERVICE_CHECK_IN_NAME,cta:'Letter · Service check-in · service D.A.V.E. QR',kind:'dave',design:clayCooleyServiceCheckInDesign('Clay Cooley Volkswagen of Richardson',tabletopLogo)},
  ...standard,
 ];
}
export function signErrors(s:SignDesign):string[] {
  const e:string[]=[];
  const service=serviceSignLayout(s);
  if(!SIGN_SIZES[s.size]||(s.paper!==undefined&&(!SIGN_PAPERS[s.paper]||!service)))e.push('Choose a supported paper size.');
  if(!s.dealer.trim()||!s.headline.trim()||!s.cta.trim())e.push('Dealer, headline and CTA are required.');
  if(s.dealer.length>100||s.headline.length>180||s.cta.length>180)e.push('Shorten the sign text.');
  if(![s.qrX,s.qrY,s.qrSize].every(Number.isFinite)||s.qrSize<15||s.qrSize>40||s.qrX<3||s.qrY<62||s.qrX+s.qrSize>97||s.qrY+s.qrSize>97)e.push('Keep the square QR inside the lower safe area (3% margins).');
  const p=SIGN_SIZES[s.size]?signPaper(s):undefined;if(p&&s.qrSize/100*p.width*25.4<25)e.push('QR must be at least 25 mm wide.');
  if(service&&p&&s.qrY+s.qrSize*p.width/p.height>SERVICE_SIGN_GEOMETRY.qrMaxBottom*100)e.push('Keep the QR above the “Scan to start” line: move it up or make it smaller.');
  return e;
}
export function approvedSignUrl(url:string, website:string, dealerOrigin='', externalDealer=''):boolean {
  try {const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||/[\\\s@]|%(2f|5c|2e|00|25)/i.test(url))return false;
    if(!/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/i.test(u.hostname)||/(localhost|\.local|\.invalid|\.test|\.internal)$/i.test(u.hostname))return false;
    return u.origin===website.replace(/\/$/,'')||(u.origin===dealerOrigin&&Boolean(externalDealer)&&u.pathname.includes(`/${externalDealer}/`));
  }catch{return false;}
}
import { isDealerManager, isDealerOwner, isDealerStaff } from "@/lib/team/roles";

export function signPermissions(roles:string[]){return {edit:isDealerStaff(roles),approve:isDealerManager(roles),origin:isDealerOwner(roles)};}
export async function signPdf(png:string,size:SignSize|Pick<SignDesign,'size'|'paper'>,title:string){const p=typeof size==='string'?SIGN_SIZES[size]:signPaper(size);const doc=await PDFDocument.create();const page=doc.addPage([p.width*72,p.height*72]);const image=await doc.embedPng(png);page.drawImage(image,{x:0,y:0,width:p.width*72,height:p.height*72});doc.setTitle(title);doc.setSubject('300 DPI. Print at Actual size / 100%. Margins are inside the page.');return doc.save();}
