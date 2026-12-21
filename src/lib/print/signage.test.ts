import {currentAssistantText} from '@/lib/assistant-brand';
import {describe,it,expect} from 'vitest';
import {PNG} from 'pngjs';import QRCode from 'qrcode';import jsQR from 'jsqr';import {PDFDocument} from 'pdf-lib';
import {serviceSignDesign,serviceSignPrintBlocker,safePanelColor,SERVICE_PICKUP_NAME,SERVICE_PICKUP_COPY,SERVICE_CERTIFY_NAME,SERVICE_CERTIFY_COPY,RICHARDSON_CERTIFY_NAME,RICHARDSON_CERTIFY_COPY,type SignDesign,SIGN_SIZES,signPreset,signErrors,signPdf,approvedSignUrl,signPermissions,clayCooleyTabletopDesign,clayCooleyWelcomeDeskDesign,clayCooleySignText,signTemplates,RICHARDSON_SIGNAGE_DEALER,CLAY_COOLEY_TABLETOP_NAME,CLAY_COOLEY_WELCOME_DESK_NAME,CLAY_COOLEY_ASSISTANT_NAME,CLAY_COOLEY_TABLETOP_PROMPT,CLAY_COOLEY_TABLETOP_EXPLANATION,CLAY_COOLEY_TABLETOP_CTA_LINES,CLAY_COOLEY_WELCOME_HEADLINE,SIGN_PAPERS,SERVICE_SIGN_LAYOUTS,SERVICE_SIGN_GEOMETRY,CLAY_COOLEY_SERVICE_LOUNGE_NAME,CLAY_COOLEY_SERVICE_CHECK_IN_NAME,CLAY_COOLEY_SERVICE_ASK,CLAY_COOLEY_SERVICE_COPY,clayCooleyServiceLoungeDesign,clayCooleyServiceCheckInDesign,signPaper,signPaperChoices,withSignPaper,signTemplateDefaults} from './signage';
describe('general signage safety',()=>{
  for(const [key,w,h] of [['letter',8.5,11],['tabloid',11,17],['poster',18,24],['large',24,36]] as const)it(`exports exact ${key} page size`,async()=>{const png=new PNG({width:2,height:2});const doc=await PDFDocument.load(await signPdf(`data:image/png;base64,${PNG.sync.write(png).toString('base64')}`,key,'TEST'));expect(doc.getPage(0).getWidth()).toBe(w*72);expect(doc.getPage(0).getHeight()).toBe(h*72);expect(SIGN_SIZES[key].width).toBe(w);});
  it('requires safe margins and square minimum QR size',()=>{expect(signErrors({...signPreset(),qrX:90})).toContain('Keep the square QR inside the lower safe area (3% margins).');expect(signErrors({...signPreset(),qrSize:5})).toContain('QR must be at least 25 mm wide.');expect(signErrors(signPreset())).toEqual([]);});
  it('decodes the general resolver QR with four-module quiet zone',async()=>{const target='https://dealer.example.com/g/0123456789abcdef0123456789abcdef';const data=PNG.sync.read(await QRCode.toBuffer(target,{margin:4,width:800,errorCorrectionLevel:'M'}));expect(jsQR(new Uint8ClampedArray(data.data),data.width,data.height)?.data).toBe(target);});
  it('permits only own dealer websites or exact configured dealer path',()=>{expect(approvedSignUrl('https://dealer.example.com/service','https://dealer.example.com')).toBe(true);expect(approvedSignUrl('https://dealeriq.co/d/abc/contact','','https://dealeriq.co','abc')).toBe(true);expect(approvedSignUrl('https://dealeriq.co/d/other/contact','','https://dealeriq.co','abc')).toBe(false);});
  it('rejects unsafe protocols, credentials, external origins and redirect parameters',()=>{for(const u of ['javascript:alert(1)','https://evil.example.com/','https://dealer.example.com/?url=https://evil.com','https://user@dealer.example.com/','https://dealer.example.com/%2e%2e/'])expect(approvedSignUrl(u,'https://dealer.example.com')).toBe(false);});
  it('consultants cannot design, approve or set production domains',()=>expect(signPermissions(['consultant'])).toEqual({edit:false,approve:false,origin:false}));
  it('inventory staff can design but cannot approve destinations',()=>expect(signPermissions(['inventory_staff'])).toEqual({edit:true,approve:false,origin:false}));
  it('only owner can configure production origin',()=>{expect(signPermissions(['sales_manager']).origin).toBe(false);expect(signPermissions(['owner']).origin).toBe(true);});
  it('recreates the supplied Richardson tabletop with a fresh QR and safe Letter geometry',()=>{const design=clayCooleyTabletopDesign('Clay Cooley Volkswagen of Richardson','/__l5e/assets-v1/approved/vw.png');expect(design).toMatchObject({size:'letter',layout:'clay-cooley-tabletop',headline:'Waiting on your car?',cta:'Scan to talk to D.A.V.E.',qrX:18,qrY:62,qrSize:21,brandLogo:'/__l5e/assets-v1/approved/vw.png'});expect(signErrors(design)).toEqual([]);expect(design.qrSize/100*SIGN_SIZES.letter.width*25.4).toBeGreaterThan(40);expect(design.qrY+design.qrSize).toBeLessThan(97);});
  it('recreates the welcome desk with a centered fresh QR and safe Letter geometry',()=>{const design=clayCooleyWelcomeDeskDesign('Clay Cooley Volkswagen of Richardson','/__l5e/assets-v1/approved/vw.png');expect(design).toMatchObject({size:'letter',layout:'clay-cooley-welcome-desk',headline:'Welcome to',cta:'Scan to start',qrX:36.5,qrY:62,qrSize:27,brandLogo:'/__l5e/assets-v1/approved/vw.png'});expect(design.qrX*2+design.qrSize).toBe(100);expect(signErrors(design)).toEqual([]);expect(design.qrSize/100*SIGN_SIZES.letter.width*25.4).toBeGreaterThan(50);expect(design.qrY+design.qrSize).toBeLessThan(97);});
  it('offers both Clay Cooley signs only to Richardson and retains every standard sign',()=>{const other_names=signTemplates('another-dealership','Clay Cooley Volkswagen of Richardson','logo-url').map(t=>t.name);const richardson=signTemplates(RICHARDSON_SIGNAGE_DEALER,'Clay Cooley Volkswagen of Richardson','logo-url');expect(richardson[0]?.name).toBe(CLAY_COOLEY_TABLETOP_NAME);expect(richardson[1]?.name).toBe(CLAY_COOLEY_WELCOME_DESK_NAME);expect(richardson).toHaveLength(12);expect(richardson.slice(6).map(t=>t.name)).toEqual(other_names.slice(0,6));const other=signTemplates('another-dealership','Other Dealer','logo-url');expect(other).toHaveLength(10);expect(other.some(t=>t.design.layout?.startsWith('clay-cooley-'))).toBe(false);});
  it('spells the assistant name exactly as the owner supplied the artwork, with no extra I',()=>{
    expect(CLAY_COOLEY_ASSISTANT_NAME).toBe('D.A.V.E.');
    for(const text of [CLAY_COOLEY_TABLETOP_PROMPT,CLAY_COOLEY_TABLETOP_EXPLANATION,CLAY_COOLEY_TABLETOP_CTA_LINES,CLAY_COOLEY_WELCOME_HEADLINE,CLAY_COOLEY_TABLETOP_NAME,clayCooleyTabletopDesign().cta,clayCooleyWelcomeDeskDesign().cta]){
      expect(text).not.toContain('D.A.I.');
    }
    expect(CLAY_COOLEY_TABLETOP_PROMPT).toContain('Ask D.A.V.E. about vehicles');
    expect(CLAY_COOLEY_WELCOME_HEADLINE).toBe('Meet D.A.V.E.');
    expect(CLAY_COOLEY_TABLETOP_CTA_LINES).toBe('SCAN TO\nTALK TO\nD.A.V.E.');
    expect(signTemplates(RICHARDSON_SIGNAGE_DEALER,'Clay Cooley Volkswagen of Richardson','logo-url').slice(0,2).every(t=>!t.name.includes('D.A.I.'))).toBe(true);
  });
  it('shows and prints the current D.A.V.E. name for every saved sign and sticker that still stores the retired spelling',()=>{
    const old='D.A.'+'I.V.E.';
    const fixed=clayCooleySignText({...clayCooleyTabletopDesign(),cta:`Scan to talk to ${old}`,dealer:`Clay Cooley ${old} tabletop`});
    expect(fixed.cta).toBe('Scan to talk to D.A.V.E.');
    expect(fixed.dealer).toBe('Clay Cooley D.A.V.E. tabletop');
    expect(fixed.headline).toBe('Waiting on your car?');
    expect(clayCooleySignText(signPreset(0,`${old} Auto Group`)).dealer).toBe('D.A.V.E. Auto Group');
    const current=signPreset(0,'Other Dealer');
    expect(clayCooleySignText(current)).toEqual(current);
    expect(currentAssistantText(`Scan Here to Speak to ${old}`)).toBe('Scan Here to Speak to D.A.V.E.');
    expect(currentAssistantText('Scan · D.A.'+'I.V.E')).toBe('Scan · D.A.V.E.');
    expect(currentAssistantText('Ask Riley today')).toBe('Ask Riley today');
  });
  it('does not let either Clay Cooley layout bypass QR safety checks',()=>{for(const design of [clayCooleyTabletopDesign(),clayCooleyWelcomeDeskDesign()]){expect(signErrors({...design,qrX:90})).toContain('Keep the square QR inside the lower safe area (3% margins).');expect(signErrors({...design,qrSize:5})).toContain('QR must be at least 25 mm wide.');}});
});
describe('Richardson service signs',()=>{
  const logo='/__l5e/assets-v1/approved/vw.png';const dealer='Clay Cooley Volkswagen of Richardson';
  const richardson=()=>signTemplates(RICHARDSON_SIGNAGE_DEALER,dealer,logo);
  const lounge=()=>richardson().find(t=>t.name==='Thinking about trading in?');const checkIn=()=>richardson().find(t=>t.name==='Dropping off your car?');
  const daveDestination={id:'dave-wide',kind:'dave',approved:true,internal_dave:true};
  it('adds exactly the two named presets with their sizes, labels and placements',()=>{
    expect(CLAY_COOLEY_SERVICE_LOUNGE_NAME).toBe('Thinking about trading in?');expect(CLAY_COOLEY_SERVICE_CHECK_IN_NAME).toBe('Dropping off your car?');
    const a=lounge()?.design,b=checkIn()?.design;if(!a||!b)throw Error('service presets missing');
    expect(a).toMatchObject({layout:'clay-cooley-service-lounge',paper:'five-by-seven',headline:'Thinking about trading in?',cta:'Scan to start',dealer,brandLogo:logo});
    expect(signPaper(a)).toMatchObject({width:5,height:7});
    expect(b).toMatchObject({layout:'clay-cooley-service-check-in',size:'letter',headline:'Dropping off your car?',cta:'Scan to start',dealer,brandLogo:logo});expect(b.paper).toBeUndefined();
    expect(signPaper(b)).toMatchObject({width:8.5,height:11});
    expect(SERVICE_SIGN_LAYOUTS['clay-cooley-service-lounge']).toMatchObject({label:'SERVICE LOUNGE',lines:'THINKING ABOUT\nTRADING IN?',placement:'Service lounge tables'});
    expect(SERVICE_SIGN_LAYOUTS['clay-cooley-service-check-in']).toMatchObject({label:'SERVICE CHECK-IN',lines:'DROPPING OFF\nYOUR CAR?',placement:'Service check-in'});
    expect(CLAY_COOLEY_SERVICE_ASK).toBe('Ask D.A.V.E.');expect(CLAY_COOLEY_SERVICE_COPY).toBe('Explore a trade and ask about current specials.');
  });
  it('keeps Richardson’s artwork, name and original layouts out of every other dealership',()=>{
    for(const id of ['another-dealership','',RICHARDSON_SIGNAGE_DEALER.toUpperCase(),`${RICHARDSON_SIGNAGE_DEALER} `]){const list=signTemplates(id,'Other Motors',logo,{logo:'https://other.example/logo.png',color:'#7a1020'});expect(list).toHaveLength(10);
      expect(list.slice(0,6).some(t=>t.design.paper!==undefined||t.design.layout!==undefined)).toBe(false);
      expect(list.some(t=>t.design.layout?.startsWith('clay-cooley-'))).toBe(false);
      expect(JSON.stringify(list)).not.toMatch(/vw\.png|Clay Cooley|Volkswagen|Richardson/);}
  });
  it('starts both on the service journey, the approved dealership-wide D.A.V.E. destination and inactive',()=>{
    const destinations=[{id:'ext-dave',kind:'dave',approved:true,internal_dave:false},{id:'pending',kind:'dave',approved:false,internal_dave:true},{id:'svc',kind:'service',approved:true,internal_dave:false},daveDestination];
    for(const [t,placement] of [[lounge(),'Service lounge tables'],[checkIn(),'Service check-in']] as const){if(!t)throw Error('missing');
      expect(signTemplateDefaults(t,destinations)).toEqual({placement,journey:'service',destination:'dave-wide',active:false});
      expect(signTemplateDefaults(t,destinations.slice(0,3))).toEqual({placement,journey:'service',destination:'',active:false});
      expect(signTemplateDefaults(t)).toEqual({placement,journey:'service',destination:'',active:false});}
  });
  it('leaves the defaults of every existing template as they were',()=>{
    const destinations=[daveDestination,{id:'svc',kind:'service',approved:true,internal_dave:false},{id:'inv',kind:'inventory',approved:false,internal_dave:false}];
    const all=richardson();
    expect(signTemplateDefaults(all[0]!,destinations)).toEqual({placement:'Tabletop / showroom',journey:'showroom',destination:'dave-wide',active:true});
    expect(signTemplateDefaults(all[1]!,destinations)).toEqual({placement:'Showroom',journey:'showroom',destination:'dave-wide',active:true});
    const service=all.find(t=>t.name==='Service signage');const inventory=all.find(t=>t.name==='Window inventory');if(!service||!inventory)throw Error('missing');
    expect(signTemplateDefaults(service,destinations)).toEqual({placement:'Showroom',journey:'showroom',destination:'svc',active:true});
    expect(signTemplateDefaults(inventory,destinations)).toEqual({placement:'Showroom',journey:'showroom',destination:'',active:false});
  });
  it('keeps existing designs and generic size choices unchanged',()=>{
    expect(Object.keys(SIGN_SIZES)).toEqual(['letter','tabloid','poster','large']);
    expect(signPreset(4,'Other Dealer')).toEqual({size:'letter',dealer:'Other Dealer',headline:'Connect with our service team',cta:'Scan for service information',accent:'green',background:'',logo:'',qrX:35,qrY:67,qrSize:30});
    expect(clayCooleyTabletopDesign(dealer,logo)).toEqual({size:'letter',dealer,headline:'Waiting on your car?',cta:'Scan to talk to D.A.V.E.',accent:'blue',background:'',logo:'',brandLogo:logo,layout:'clay-cooley-tabletop',qrX:18,qrY:62,qrSize:21});
    expect(clayCooleyWelcomeDeskDesign(dealer,logo)).toEqual({size:'letter',dealer,headline:'Welcome to',cta:'Scan to start',accent:'blue',background:'',logo:'',brandLogo:logo,layout:'clay-cooley-welcome-desk',qrX:36.5,qrY:62,qrSize:27});
    for(const d of [signPreset(),clayCooleyTabletopDesign(),clayCooleyWelcomeDeskDesign()]){expect(signPaperChoices(d).map(c=>c.value)).toEqual(['letter','tabloid','poster','large']);expect(withSignPaper(d,'five-by-seven')).toBe(d);expect(signErrors({...d,paper:'five-by-seven'})).toContain('Choose a supported paper size.');expect(signPaper(d)).toBe(SIGN_SIZES.letter);}
    expect(withSignPaper(signPreset(),'poster').size).toBe('poster');
  });
  it('offers 5 × 7 only on the service layouts and switches cleanly back to a standard size',()=>{
    const a=clayCooleyServiceLoungeDesign(dealer,logo),b=clayCooleyServiceCheckInDesign(dealer,logo);
    expect(signPaperChoices(a).map(c=>c.value)).toEqual(['five-by-seven','letter','tabloid','poster','large']);expect(signPaperChoices(a)[0]?.label).toBe('5 × 7 in');
    const small=withSignPaper(b,'five-by-seven');expect(small.paper).toBe('five-by-seven');expect(small.size).toBe('letter');expect(signErrors(small)).toEqual([]);
    const back=withSignPaper(a,'letter');expect('paper' in back).toBe(false);expect(back.size).toBe('letter');expect(signErrors(back)).toEqual([]);
  });
  it('centres a valid QR of at least 25 mm in the lower panel at both sizes',()=>{
    const g=SERVICE_SIGN_GEOMETRY;
    for(const d of [clayCooleyServiceLoungeDesign(dealer,logo),clayCooleyServiceCheckInDesign(dealer,logo),withSignPaper(clayCooleyServiceCheckInDesign(dealer,logo),'five-by-seven'),withSignPaper(clayCooleyServiceLoungeDesign(dealer,logo),'letter')]){
      const p=signPaper(d);expect(signErrors(d)).toEqual([]);expect(d.qrX*2+d.qrSize).toBe(100);expect(d.qrSize/100*p.width*25.4).toBeGreaterThanOrEqual(25);
      const top=d.qrY/100,bottom=top+d.qrSize/100*p.width/p.height;
      expect(top).toBeGreaterThanOrEqual(g.qrMinTop);expect(top).toBeGreaterThan(g.navyEnd);expect(top).toBeGreaterThanOrEqual(g.testTop+g.testHeight);expect(top).toBeGreaterThanOrEqual(g.copyTop+g.copyHeight);expect(bottom).toBeLessThanOrEqual(g.qrMaxBottom);expect(bottom).toBeLessThan(g.scanTop);
      // the stored-size contract the database trigger checks (standard size key, 3% margins, lower area)
      expect(['letter','tabloid','poster','large']).toContain(d.size);expect(d.qrX).toBeGreaterThanOrEqual(3);expect(d.qrY).toBeGreaterThanOrEqual(62);expect(d.qrSize).toBeGreaterThanOrEqual(15);expect(d.qrSize).toBeLessThanOrEqual(40);expect(d.qrX+d.qrSize).toBeLessThanOrEqual(97);expect(d.qrY+d.qrSize).toBeLessThanOrEqual(97);
    }
    expect(clayCooleyServiceLoungeDesign().qrSize/100*SIGN_PAPERS['five-by-seven'].width*25.4).toBeCloseTo(38.1,1);
  });
  it('does not let the service layout bypass QR safety checks',()=>{
    for(const d of [clayCooleyServiceLoungeDesign(),clayCooleyServiceCheckInDesign()]){
      expect(signErrors({...d,qrX:90})).toContain('Keep the square QR inside the lower safe area (3% margins).');expect(signErrors({...d,qrY:50})).toContain('Keep the square QR inside the lower safe area (3% margins).');
      expect(signErrors({...d,qrSize:5})).toContain('QR must be at least 25 mm wide.');
      expect(signErrors({...d,qrY:70})).toContain('Keep the QR above the “Scan to start” line: move it up or make it smaller.');}
    expect(signErrors({...clayCooleyServiceLoungeDesign(),qrSize:19,qrX:40.5})).toContain('QR must be at least 25 mm wide.');
    expect(signErrors({...clayCooleyServiceCheckInDesign(),qrSize:19,qrX:40.5})).toEqual([]);
  });
  it('keeps the logo clear of the label and every block in order at both sizes',()=>{
    const g=SERVICE_SIGN_GEOMETRY;const logoBottom=g.logoTop+g.logoMaxHeight;
    expect(g.logoTop).toBe(.038);expect(g.logoMaxHeight).toBe(.132);expect(g.labelTop).toBe(.197);expect(g.headlineTops).toEqual([.242,.318]);expect(g.askTop).toBe(.397);expect(g.navyEnd).toBe(.468);expect(g.copyTop).toBe(.49);
    for(const d of [clayCooleyServiceLoungeDesign(),clayCooleyServiceCheckInDesign()]){const mm=signPaper(d).height*25.4;
      expect((g.labelTop-logoBottom)*mm).toBeGreaterThan(4);
      expect(g.labelTop+g.labelHeight).toBeLessThanOrEqual(g.headlineTops[0]);expect(g.headlineTops[0]+g.headlineHeight).toBeLessThanOrEqual(g.headlineTops[1]);expect(g.headlineTops[1]+g.headlineHeight).toBeLessThanOrEqual(g.askTop);expect(g.askTop+g.askHeight).toBeLessThanOrEqual(g.navyEnd);
      expect(g.copyTop).toBeGreaterThan(g.navyEnd);expect(g.copyTop+g.copyHeight).toBeLessThanOrEqual(g.testTop);expect(g.scanTop+g.scanHeight).toBeLessThanOrEqual(g.dealerTops[0]);expect(g.dealerTops[0]+g.dealerHeight).toBeLessThanOrEqual(g.dealerTops[1]);expect(g.dealerTops[1]+g.dealerHeight).toBeLessThanOrEqual(.97);}
  });
  it('exports true 5 × 7 and Letter PDF pages from the designs',async()=>{const png=`data:image/png;base64,${PNG.sync.write(new PNG({width:2,height:2})).toString('base64')}`;
    const a=await PDFDocument.load(await signPdf(png,clayCooleyServiceLoungeDesign(),'TEST'));expect(a.getPage(0).getWidth()).toBe(360);expect(a.getPage(0).getHeight()).toBe(504);
    const b=await PDFDocument.load(await signPdf(png,clayCooleyServiceCheckInDesign(),'TEST'));expect(b.getPage(0).getWidth()).toBe(612);expect(b.getPage(0).getHeight()).toBe(792);});
});

describe('standard service signs for every dealership',()=>{
  const vw='/__l5e/assets-v1/approved/vw.png',own={logo:'https://other.example/logo.png',color:'#7A1020'};
  const other=()=>signTemplates('another-dealership','Other Motors',vw,own),rich=()=>signTemplates(RICHARDSON_SIGNAGE_DEALER,'Clay Cooley Volkswagen of Richardson',vw,own);
  const byLayout=(list:ReturnType<typeof other>,layout:string)=>list.filter(t=>t.design.layout===layout);
  const dave={id:'dave-wide',kind:'dave',approved:true,internal_dave:true};
  it('gives every dealership the four service signs in its own name, logo and color',()=>{
    const list=other().slice(6);
    expect(list.map(t=>[t.name,t.design.layout,signPaper(t.design).label])).toEqual([['Thinking about trading in?','service-lounge','5 × 7 in'],['Dropping off your car?','service-check-in','Letter · 8.5 × 11 in'],['In a rush? Take D.A.V.E. with you.','service-pickup','5 × 7 in'],['Could we certify your vehicle?','service-certify','Letter · 8.5 × 11 in']]);
    for(const t of list){expect(t.design).toMatchObject({dealer:'Other Motors',brandLogo:'https://other.example/logo.png',panel:'#7a1020',cta:'Scan to start',qrX:35,qrY:62.5,qrSize:30});expect(signErrors(t.design)).toEqual([]);expect(t.kind).toBe('dave');}
    expect(SERVICE_SIGN_LAYOUTS['service-lounge']).toBe(SERVICE_SIGN_LAYOUTS['clay-cooley-service-lounge']);expect(SERVICE_SIGN_LAYOUTS['service-check-in']).toBe(SERVICE_SIGN_LAYOUTS['clay-cooley-service-check-in']);
  });
  it('falls back to a neutral sign when a dealership has no logo or an unreadable color, never to another store’s brand',()=>{
    const bare=signTemplates('another-dealership','Other Motors',vw).slice(6);
    for(const t of bare){expect(t.design.brandLogo).toBe('');expect(t.design.panel).toBeUndefined();expect(t.design.accent).toBe('blue');expect(JSON.stringify(t.design)).not.toMatch(/vw\.png|Clay Cooley|Volkswagen/);}
    expect(safePanelColor('#7A1020')).toBe('#7a1020');expect(safePanelColor('#ffffff')).toBe('');expect(safePanelColor('#f5d000')).toBe('');expect(safePanelColor('red')).toBe('');expect(safePanelColor('url(x)')).toBe('');expect(safePanelColor(null)).toBe('');
    expect(serviceSignDesign('service-pickup','Other Motors',{color:'#ffffff'}).panel).toBeUndefined();
    expect(signErrors({...signPreset(),panel:'#7a1020'})).toContain('That color or wording is not available on this sign.');
    expect(signErrors({...serviceSignDesign('service-pickup','Other Motors'),panel:'#ffffff'})).toContain('That color or wording is not available on this sign.');
  });
  it('words the two new signs as approved, with dealer-confirmed eligibility and no guarantee',()=>{
    expect(SERVICE_PICKUP_NAME).toBe('In a rush? Take D.A.V.E. with you.');
    expect(SERVICE_PICKUP_COPY.split('\n')).toEqual(['Thinking about trading or selling your car?','Scan now. Chat when you’re ready.','No pressure. Take your time.']);
    expect(SERVICE_SIGN_LAYOUTS['service-pickup']).toMatchObject({label:'SERVICE PICKUP',placement:'Service cashier / pickup',lines:'IN A RUSH?\nTAKE D.A.V.E. WITH YOU.'});
    expect(SERVICE_CERTIFY_NAME).toBe('Could we certify your vehicle?');expect(SERVICE_CERTIFY_COPY.split('\n')).toEqual(['See what your car could be worth.','Dealer-confirmed eligibility. No guarantee.']);
    for(const copy of [SERVICE_CERTIFY_COPY,RICHARDSON_CERTIFY_COPY,SERVICE_PICKUP_COPY]){expect(copy.length).toBeLessThanOrEqual(180);expect(copy).not.toMatch(/guaranteed|is certified|we will certify|\$|%|APR|save/i);}
  });
  it('adds the two new signs to Richardson in its Volkswagen branding without duplicating or changing the existing four',()=>{
    const list=rich();expect(list).toHaveLength(12);expect(new Set(list.map(t=>t.name)).size).toBe(12);
    expect(list.slice(0,4).map(t=>t.design.layout)).toEqual(['clay-cooley-tabletop','clay-cooley-welcome-desk','clay-cooley-service-lounge','clay-cooley-service-check-in']);
    expect(list[2]?.design).toEqual(clayCooleyServiceLoungeDesign('Clay Cooley Volkswagen of Richardson',vw));expect(list[3]?.design).toEqual(clayCooleyServiceCheckInDesign('Clay Cooley Volkswagen of Richardson',vw));
    expect(list[2]?.design).toEqual({size:'letter',paper:'five-by-seven',dealer:'Clay Cooley Volkswagen of Richardson',headline:'Thinking about trading in?',cta:'Scan to start',accent:'blue',background:'',logo:'',brandLogo:vw,layout:'clay-cooley-service-lounge',qrX:35,qrY:62.5,qrSize:30});
    expect(byLayout(list,'service-lounge')).toHaveLength(0);expect(byLayout(list,'service-check-in')).toHaveLength(0);
    const pickup=byLayout(list,'service-pickup')[0]?.design,certify=byLayout(list,'service-certify')[0]?.design;if(!pickup||!certify)throw Error('missing');
    expect(pickup).toMatchObject({dealer:'Clay Cooley Volkswagen of Richardson',brandLogo:vw,headline:SERVICE_PICKUP_NAME,paper:'five-by-seven'});expect(pickup.panel).toBeUndefined();
    expect(certify).toMatchObject({brandLogo:vw,headline:RICHARDSON_CERTIFY_NAME,copy:RICHARDSON_CERTIFY_COPY,size:'letter'});expect(certify.paper).toBeUndefined();expect(RICHARDSON_CERTIFY_COPY).toMatch(/Volkswagen.*Dealer-confirmed eligibility\. No guarantee\./s);
    expect(signErrors(pickup)).toEqual([]);expect(signErrors(certify)).toEqual([]);
  });
  it('starts every service sign inactive on the service journey with only the approved dealership-wide D.A.V.E. destination',()=>{
    const showroomOnly=[{id:'svc',kind:'service',approved:true,internal_dave:false},{id:'ext',kind:'dave',approved:true,internal_dave:false},{id:'pending',kind:'dave',approved:false,internal_dave:true}];
    const placements:Record<string,string>={'service-lounge':'Service lounge tables','service-check-in':'Service check-in','service-pickup':'Service cashier / pickup','service-certify':'Service drive'};
    for(const t of [...other().slice(6),...rich().slice(4,6)]){const placement=placements[t.design.layout??''];
      expect(signTemplateDefaults(t,[...showroomOnly,dave])).toEqual({placement,journey:'service',destination:'dave-wide',active:false});
      expect(signTemplateDefaults(t,showroomOnly)).toEqual({placement,journey:'service',destination:'',active:false});} // no showroom or outside fallback
    expect(other().slice(0,6).map(t=>signTemplateDefaults(t,[dave]).journey)).toEqual(Array(6).fill('showroom'));
  });
  it('blocks a real print of a service sign until it is active on the service journey with the approved D.A.V.E. destination',()=>{
    const d=serviceSignDesign('service-pickup','Other Motors');
    expect(serviceSignPrintBlocker(d,{journey:'service',active:false,destination:dave})).toMatch(/not active yet/);
    expect(serviceSignPrintBlocker(d,{journey:'showroom',active:true,destination:dave})).toMatch(/journey to Service/);
    expect(serviceSignPrintBlocker(d,{journey:'service',active:true,destination:null})).toMatch(/never prints with a showroom or outside link/);
    expect(serviceSignPrintBlocker(d,{journey:'service',active:true,destination:{id:'x',kind:'service',approved:true,internal_dave:false}})).toMatch(/approved Talk to D\.A\.V\.E\./);
    expect(serviceSignPrintBlocker(d,{journey:'service',active:true,destination:{...dave,approved:false}})).not.toBe('');
    expect(serviceSignPrintBlocker(d,{journey:'service',active:true,destination:dave})).toBe('');
    expect(serviceSignPrintBlocker(clayCooleyServiceLoungeDesign(),{journey:'showroom',active:true,destination:dave})).not.toBe('');
    for(const x of [signPreset(),clayCooleyTabletopDesign(),clayCooleyWelcomeDeskDesign()])expect(serviceSignPrintBlocker(x,{journey:'showroom',active:false,destination:null})).toBe(''); // other signs keep their own rules
  });
  it('keeps the QR safe area and prints true 5 × 7 and Letter for every variant',async()=>{
    const g=SERVICE_SIGN_GEOMETRY;const png=`data:image/png;base64,${PNG.sync.write(new PNG({width:2,height:2})).toString('base64')}`;
    const designs:SignDesign[]=[...other().slice(6),...rich().slice(4,6)].flatMap(t=>[withSignPaper(t.design,'five-by-seven'),withSignPaper(t.design,'letter')]);expect(designs).toHaveLength(12);
    for(const d of designs){const p=signPaper(d);expect(signErrors(d)).toEqual([]);expect(d.qrX*2+d.qrSize).toBe(100);expect(d.qrSize/100*p.width*25.4).toBeGreaterThanOrEqual(25);
      const top=d.qrY/100,bottom=top+d.qrSize/100*p.width/p.height;expect(top).toBeGreaterThanOrEqual(g.copyTop+g.copyHeight);expect(bottom).toBeLessThan(g.scanTop);expect(d.qrY).toBeGreaterThanOrEqual(62);expect(['letter','tabloid','poster','large']).toContain(d.size);
      const page=(await PDFDocument.load(await signPdf(png,d,'TEST'))).getPage(0);expect([page.getWidth(),page.getHeight()]).toEqual(d.paper?[360,504]:[612,792]);
      expect(signPaperChoices(d).map(c=>c.value)).toEqual(['five-by-seven','letter','tabloid','poster','large']);}
  });
});
