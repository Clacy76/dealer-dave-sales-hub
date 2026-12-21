import { PDFDocument } from 'pdf-lib';
export const SIGN_SIZES = {
  letter: { label: 'Letter · 8.5 × 11 in', width: 8.5, height: 11 },
  tabloid: { label: '11 × 17 in', width: 11, height: 17 },
  poster: { label: '18 × 24 in', width: 18, height: 24 },
  large: { label: '24 × 36 in', width: 24, height: 36 },
} as const;
export type SignSize = keyof typeof SIGN_SIZES;
/** Extra papers offered only to the layouts in SERVICE_SIGN_LAYOUTS. Saved signs keep a standard `size` beside `paper`, so the generic size choices and the stored size contract stay as they were. */
export const SIGN_PAPERS = { 'five-by-seven': { label: '5 × 7 in', width: 5, height: 7 }, /** Landscape, two printed sides; offered only to the service pickup postcard. */ postcard: { label: '4 × 6 in postcard · two-sided', width: 6, height: 4 } } as const;
export type SignPaper = keyof typeof SIGN_PAPERS;
export type SignLayout = 'clay-cooley-tabletop'|'clay-cooley-welcome-desk'|'clay-cooley-service-lounge'|'clay-cooley-service-check-in'|'service-lounge'|'service-check-in'|'service-pickup'|'service-certify'|'service-pickup-postcard';
export type SignDesign = { size: SignSize; dealer: string; headline: string; cta: string; accent: 'blue'|'green'|'red'|'graphite'; background: string; logo: string; qrX: number; qrY: number; qrSize: number; layout?: SignLayout; brandLogo?: string; paper?: SignPaper; /** Standard service signs only: the dealership's own dark brand color for the upper panel, and brand-specific supporting copy. */ panel?: string; copy?: string; /** Postcard only: a project-hosted photo for the front. */ photo?: string };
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
export const SERVICE_PICKUP_NAME = 'In a rush? Take D.A.V.E. with you.';
export const SERVICE_PICKUP_COPY = 'Thinking about trading or selling your car?\nScan now. Chat when you’re ready.\nNo pressure. Take your time.';
export const SERVICE_CERTIFY_NAME = 'Could we certify your vehicle?';
export const SERVICE_CERTIFY_COPY = 'See what your car could be worth.\nDealer-confirmed eligibility. No guarantee.';
/** Richardson's Volkswagen wording for the same sign; eligibility stays dealer-confirmed and nothing is guaranteed. */
export const RICHARDSON_CERTIFY_NAME = 'Could we certify your Volkswagen?';
export const RICHARDSON_CERTIFY_COPY = 'See what your Volkswagen could be worth.\nDealer-confirmed eligibility. No guarantee.';
const LOUNGE = { label: 'SERVICE LOUNGE', headline: CLAY_COOLEY_SERVICE_LOUNGE_NAME, lines: 'THINKING ABOUT\nTRADING IN?', placement: 'Service lounge tables', copy: CLAY_COOLEY_SERVICE_COPY } as const;
const CHECK_IN = { label: 'SERVICE CHECK-IN', headline: CLAY_COOLEY_SERVICE_CHECK_IN_NAME, lines: 'DROPPING OFF\nYOUR CAR?', placement: 'Service check-in', copy: CLAY_COOLEY_SERVICE_COPY } as const;
/** One shared service sign in four variants. The `clay-cooley-*` keys are Richardson's saved originals and render exactly as before; the plain keys are the same variants for every dealership, in that dealership's own logo, color and name. */
export const SERVICE_SIGN_LAYOUTS = {
 'clay-cooley-service-lounge': LOUNGE,
 'clay-cooley-service-check-in': CHECK_IN,
 'service-lounge': LOUNGE,
 'service-check-in': CHECK_IN,
 'service-pickup': { label: 'SERVICE PICKUP', headline: SERVICE_PICKUP_NAME, lines: 'IN A RUSH?\nTAKE D.A.V.E. WITH YOU.', placement: 'Service cashier / pickup', copy: SERVICE_PICKUP_COPY },
 'service-certify': { label: 'SERVICE DRIVE', headline: SERVICE_CERTIFY_NAME, lines: 'COULD WE CERTIFY\nYOUR VEHICLE?', placement: 'Service drive', copy: SERVICE_CERTIFY_COPY },
} as const;
export type ServiceSignLayout = keyof typeof SERVICE_SIGN_LAYOUTS;
export function serviceSignLayout(s:Pick<SignDesign,'layout'>):ServiceSignLayout|null{return s.layout&&s.layout in SERVICE_SIGN_LAYOUTS?s.layout as ServiceSignLayout:null;}
/** Vertical positions as fractions of page height (widths stay % of page width), shared by renderer, validation and tests so both sizes keep the same proportions. */
export const SERVICE_SIGN_GEOMETRY = { logoTop: .038, logoMaxHeight: .132, labelTop: .197, labelHeight: .032, headlineTops: [.242, .318], headlineHeight: .07, askTop: .397, askHeight: .052, navyEnd: .468, copyTop: .49, copyHeight: .088, testTop: .586, testHeight: .026, qrMinTop: .62, qrMaxBottom: .865, scanTop: .875, scanHeight: .036, dealerTops: [.916, .943], dealerHeight: .026 } as const;
/** A hex brand color is used for the panel only when white text stays readable on it; anything else falls back to the neutral navy. */
export function safePanelColor(hex:string|null|undefined):string{
 const m=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec((hex??'').trim());if(!m)return '';
 const [r,g,b]=[m[1],m[2],m[3]].map(x=>{const v=parseInt(x??'0',16)/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});
 return .2126*(r??0)+.7152*(g??0)+.0722*(b??0)<=.18?`#${m[1]}${m[2]}${m[3]}`.toLowerCase():'';
}
export type ServiceSignBrand={logo?:string|null;color?:string|null;headline?:string;copy?:string};
/** A service sign for any dealership: that store's own name, logo and color, with nothing borrowed from another store. */
export function serviceSignDesign(layout:ServiceSignLayout,dealer:string,brand:ServiceSignBrand={},paper?:SignPaper):SignDesign{
 const panel=safePanelColor(brand.color);
 return {...clayCooleyServiceDesign(layout,dealer,brand.logo??'',paper),...(brand.headline?{headline:brand.headline}:{}),...(panel?{panel}:{}),...(brand.copy?{copy:brand.copy}:{})};
}
function clayCooleyServiceDesign(layout:ServiceSignLayout,dealer:string,brandLogo:string,paper?:SignPaper):SignDesign{
 return {size:'letter',...(paper?{paper}:{}),dealer,headline:SERVICE_SIGN_LAYOUTS[layout].headline,cta:CLAY_COOLEY_SERVICE_CTA,accent:'blue',background:'',logo:'',brandLogo,layout,qrX:35,qrY:62.5,qrSize:30};
}
export function clayCooleyServiceLoungeDesign(dealer='Clay Cooley Volkswagen of Richardson',brandLogo=''):SignDesign{return clayCooleyServiceDesign('clay-cooley-service-lounge',dealer,brandLogo,'five-by-seven');}
export function clayCooleyServiceCheckInDesign(dealer='Clay Cooley Volkswagen of Richardson',brandLogo=''):SignDesign{return clayCooleyServiceDesign('clay-cooley-service-check-in',dealer,brandLogo);}
/** Two-sided 4 × 6 handout for service pickup: one design, front and back, with its own QR position fixed by the layout. */
export const POSTCARD_LAYOUT = 'service-pickup-postcard' as const;
export const SERVICE_POSTCARD_NAME = 'Service Pickup · Take D.A.V.E. With You';
export const SERVICE_POSTCARD_PLACEMENT = 'Service pickup · handout postcard';
export const SERVICE_POSTCARD_HEADLINE = 'Service done. What’s your car worth now?';
export const SERVICE_POSTCARD_COPY = 'Ask what your car could be worth.\nOn your break or back at home.';
export const SERVICE_POSTCARD_CTA = 'Scan when you’re ready';
export const SERVICE_POSTCARD_TAG = 'SERVICE PICKUP';
export const SERVICE_POSTCARD_BACK_LABEL = 'TAKE D.A.V.E. WITH YOU';
export const SERVICE_POSTCARD_BACK_LINES = 'Keep it.\nSell it.\nTrade it.';
export const SERVICE_POSTCARD_FOOT = 'NO PRESSURE.  YOUR CALL.';
export const SERVICE_POSTCARD_PROOF = 'DESIGN PROOF  /  QR NOT ACTIVE';
/** Richardson's approved Volkswagen wording for the same postcard. */
export const RICHARDSON_POSTCARD_HEADLINE = 'Service done. What’s your VW worth now?';
export const RICHARDSON_POSTCARD_COPY = 'Ask what your VW could be worth.\nOn your break or back at home.';
/** Postcard positions: x and widths are % of the 6 in width; tops and heights are fractions of the 4 in height. The QR square (with its four-module white margin) sits on the back, clear of the button and the lower rule. */
export const POSTCARD_GEOMETRY = { photoLeft: 53.2, bandTop: .84, qrX: 64.3, qrTop: .25, qrSize: 29.2, buttonTop: .722, buttonHeight: .076, ruleTop: .875, textLeft: 5.3, textMaxWidth: 55 } as const;
export const isPostcard=(s:Pick<SignDesign,'layout'>)=>s.layout===POSTCARD_LAYOUT;
/** Every service-journey design: the four service signs and the pickup postcard. */
export const isServiceSign=(s:Pick<SignDesign,'layout'>)=>Boolean(serviceSignLayout(s))||isPostcard(s);
export const signPageCount=(s:Pick<SignDesign,'layout'>)=>isPostcard(s)?2:1;
/** Only a photo hosted by this project can be placed on the postcard; nothing is fetched from the public web. */
export const postcardPhotoAllowed=(url:string)=>/^\/__l5e\/assets-v1\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+\.(jpg|jpeg|png)$/.test(url);
export type PostcardBrand=ServiceSignBrand&{photo?:string|null};
/** The pickup postcard for any dealership: its own name, logo and dark color, generic wording and no photo unless one is supplied for that store. */
export function servicePostcardDesign(dealer:string,brand:PostcardBrand={}):SignDesign{
 const panel=safePanelColor(brand.color);
 return {size:'letter',paper:'postcard',dealer,headline:brand.headline||SERVICE_POSTCARD_HEADLINE,cta:SERVICE_POSTCARD_CTA,accent:'blue',background:'',logo:'',brandLogo:brand.logo??'',layout:POSTCARD_LAYOUT,qrX:35,qrY:62.5,qrSize:30,copy:brand.copy||SERVICE_POSTCARD_COPY,...(panel?{panel}:{}),...(brand.photo?{photo:brand.photo}:{})};
}
/** Printed page for a design: the layout-scoped paper when present, otherwise the standard size. */
export function signPaper(s:Pick<SignDesign,'size'|'paper'>):{label:string;width:number;height:number}{return (s.paper?SIGN_PAPERS[s.paper]:undefined)??SIGN_SIZES[s.size];}
/** Paper choices for the designer: the four standard sizes for every sign, plus 5 × 7 only on the service layouts. */
export function signPaperChoices(s:Pick<SignDesign,'layout'>):{value:string;label:string}[]{
 if(isPostcard(s))return [{value:'postcard',label:SIGN_PAPERS.postcard.label}];
 const standard=Object.entries(SIGN_SIZES).map(([value,p])=>({value,label:p.label}));
 return serviceSignLayout(s)?[{value:'five-by-seven',label:SIGN_PAPERS['five-by-seven'].label},...standard]:standard;
}
export function withSignPaper(s:SignDesign,value:string):SignDesign{
 if(isPostcard(s))return s;
 const {paper:_paper,...rest}=s;
 if(value in SIGN_PAPERS)return value==='five-by-seven'&&serviceSignLayout(s)?{...rest,size:'letter',paper:'five-by-seven'}:s;
 return value in SIGN_SIZES?{...rest,size:value as SignSize}:s;
}
export type SignTemplateChoice={name:string;headline:string;cta:string;kind:string;design:SignDesign};
type TemplateDestination={id:string;kind:string;approved:boolean;internal_dave?:boolean|null};
/** What picking a gallery template pre-fills. Service signs start inactive on the approved dealership-wide D.A.V.E. destination; every other template keeps its original defaults. */
export function signTemplateDefaults(t:SignTemplateChoice,destinations:readonly TemplateDestination[]=[]):{placement:string;journey:'showroom'|'service';destination:string;active:boolean}{
 if(isPostcard(t.design))return {placement:SERVICE_POSTCARD_PLACEMENT,journey:'service',destination:destinations.find(d=>d.kind==='dave'&&d.internal_dave===true&&d.approved)?.id??'',active:false};
 const service=serviceSignLayout(t.design);
 if(service)return {placement:SERVICE_SIGN_LAYOUTS[service].placement,journey:'service',destination:destinations.find(d=>d.kind==='dave'&&d.internal_dave===true&&d.approved)?.id??'',active:false};
 const destination=destinations.find(d=>d.kind===t.kind&&d.approved)?.id??'';
 return {placement:t.design.layout==='clay-cooley-tabletop'?'Tabletop / showroom':'Showroom',journey:'showroom',destination,active:Boolean(destination)};
}
export type SignBrand={logo?:string|null;color?:string|null};
function serviceTemplate(layout:ServiceSignLayout,dealer:string,brand:ServiceSignBrand,paper?:SignPaper):SignTemplateChoice{
 const design=serviceSignDesign(layout,dealer,brand,paper);
 return {name:design.headline,headline:design.headline,cta:`${paper?SIGN_PAPERS[paper].label.replace(' in',''):'Letter'} · ${SERVICE_SIGN_LAYOUTS[layout].placement} · service D.A.V.E. QR`,kind:'dave',design};
}
/** Gallery for one dealership. `own` is that dealership's own logo and color; Richardson's approved artwork (`tabletopLogo`) is used only for Richardson. */
export function signTemplates(dealerId:string,dealer='Your dealership',tabletopLogo='',own:SignBrand={}):SignTemplateChoice[]{
 const standard=SIGN_PRESETS.map((p,index)=>({...p,design:signPreset(index,dealer)}));
 if(dealerId!==RICHARDSON_SIGNAGE_DEALER)return [
  ...standard,
  serviceTemplate('service-lounge',dealer,own,'five-by-seven'),serviceTemplate('service-check-in',dealer,own),
  serviceTemplate('service-pickup',dealer,own,'five-by-seven'),serviceTemplate('service-certify',dealer,own),
 ];
 const richardson='Clay Cooley Volkswagen of Richardson',vw={logo:tabletopLogo};
 return [
  {name:CLAY_COOLEY_TABLETOP_NAME,headline:'Waiting on your car?',cta:'Letter · dealership-wide D.A.V.E. QR',kind:'dave',design:clayCooleyTabletopDesign(richardson,tabletopLogo)},
  {name:CLAY_COOLEY_WELCOME_DESK_NAME,headline:'Welcome to',cta:'Letter · centered QR · D.A.V.E. welcome',kind:'dave',design:clayCooleyWelcomeDeskDesign(richardson,tabletopLogo)},
  {name:CLAY_COOLEY_SERVICE_LOUNGE_NAME,headline:CLAY_COOLEY_SERVICE_LOUNGE_NAME,cta:'5 × 7 · Service lounge tables · service D.A.V.E. QR',kind:'dave',design:clayCooleyServiceLoungeDesign(richardson,tabletopLogo)},
  {name:CLAY_COOLEY_SERVICE_CHECK_IN_NAME,headline:CLAY_COOLEY_SERVICE_CHECK_IN_NAME,cta:'Letter · Service check-in · service D.A.V.E. QR',kind:'dave',design:clayCooleyServiceCheckInDesign(richardson,tabletopLogo)},
  serviceTemplate('service-pickup',richardson,vw,'five-by-seven'),
  serviceTemplate('service-certify',richardson,{...vw,headline:RICHARDSON_CERTIFY_NAME,copy:RICHARDSON_CERTIFY_COPY}),
  ...standard,
 ];
}
/** Handouts for one dealership. Kept apart from `signTemplates`, so the sign gallery lists stay exactly as they were. Richardson's approved Volkswagen wording, logo and supplied photo are used only for Richardson. */
export function handoutTemplates(dealerId:string,dealer='Your dealership',own:SignBrand={},richardson:{logo?:string;pickupPhoto?:string}={}):SignTemplateChoice[]{
 const design=dealerId===RICHARDSON_SIGNAGE_DEALER
  ?servicePostcardDesign('Clay Cooley Volkswagen of Richardson',{logo:richardson.logo??'',headline:RICHARDSON_POSTCARD_HEADLINE,copy:RICHARDSON_POSTCARD_COPY,photo:richardson.pickupPhoto??''})
  :servicePostcardDesign(dealer,own);
 return [{name:SERVICE_POSTCARD_NAME,headline:design.headline,cta:'4 × 6 postcard · two-sided · Service pickup handout · service D.A.V.E. QR',kind:'dave',design}];
}
/** Gallery sections. A handout that is also a service piece appears under both headings as the same template, never a copy. */
export function signTemplateGroups(signs:readonly SignTemplateChoice[],handouts:readonly SignTemplateChoice[]):{title:string;items:SignTemplateChoice[]}[]{
 return [
  {title:'Showroom & general',items:signs.filter(t=>!isServiceSign(t.design))},
  {title:'Service',items:[...signs.filter(t=>isServiceSign(t.design)),...handouts.filter(t=>isServiceSign(t.design))]},
  {title:'Handouts & Marketing',items:[...handouts]},
 ].filter(g=>g.items.length>0);
}
/** Why a service sign cannot be printed for real yet, or '' when it can. A service sign prints only while it is active, on the service journey and bound to the store's approved dealership-wide D.A.V.E. destination; it never falls back to a showroom destination. */
export function serviceSignPrintBlocker(design:Pick<SignDesign,'layout'>,sign:{journey:string;active:boolean;destination?:TemplateDestination|null|undefined}):string{
 if(!isServiceSign(design))return '';
 if(sign.journey!=='service')return 'This is a service sign: set its D.A.V.E. journey to Service before printing.';
 if(!sign.destination||sign.destination.kind!=='dave'||sign.destination.internal_dave!==true||!sign.destination.approved)return 'Choose this dealership’s approved Talk to D.A.V.E. destination before printing. A service sign never prints with a showroom or outside link.';
 if(!sign.active)return 'This service sign is not active yet. Test it, then activate it before printing.';
 return '';
}
export function signErrors(s:SignDesign):string[] {
  const e:string[]=[];
  const service=serviceSignLayout(s);
  const postcard=isPostcard(s);
  if(!SIGN_SIZES[s.size]||(postcard?s.paper!=='postcard':s.paper!==undefined&&(s.paper!=='five-by-seven'||!service)))e.push('Choose a supported paper size.');
  if(s.photo!==undefined&&(!postcard||!postcardPhotoAllowed(s.photo)))e.push('That photo is not available on this sign.');
  if(!s.dealer.trim()||!s.headline.trim()||!s.cta.trim())e.push('Dealer, headline and CTA are required.');
  if(s.dealer.length>100||s.headline.length>180||s.cta.length>180||(s.copy??'').length>180)e.push('Shorten the sign text.');
  if((s.copy!==undefined||s.panel!==undefined)&&(!(service||postcard)||(s.panel!==undefined&&safePanelColor(s.panel)!==s.panel)))e.push('That color or wording is not available on this sign.');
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
export async function signPdf(png:string|readonly string[],size:SignSize|Pick<SignDesign,'size'|'paper'>,title:string){const p=typeof size==='string'?SIGN_SIZES[size]:signPaper(size);const doc=await PDFDocument.create();for(const side of typeof png==='string'?[png]:png){const page=doc.addPage([p.width*72,p.height*72]);const image=await doc.embedPng(side);page.drawImage(image,{x:0,y:0,width:p.width*72,height:p.height*72});}doc.setTitle(title);doc.setSubject('300 DPI. Print at Actual size / 100%. Margins are inside the page.');return doc.save();}
