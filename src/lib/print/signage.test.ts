import {currentAssistantText} from '@/lib/assistant-brand';
import {describe,it,expect} from 'vitest';
import {PNG} from 'pngjs';import QRCode from 'qrcode';import jsQR from 'jsqr';import {PDFDocument} from 'pdf-lib';
import {SIGN_SIZES,signPreset,signErrors,signPdf,approvedSignUrl,signPermissions,clayCooleyTabletopDesign,clayCooleyWelcomeDeskDesign,clayCooleySignText,signTemplates,RICHARDSON_SIGNAGE_DEALER,CLAY_COOLEY_TABLETOP_NAME,CLAY_COOLEY_WELCOME_DESK_NAME,CLAY_COOLEY_ASSISTANT_NAME,CLAY_COOLEY_TABLETOP_PROMPT,CLAY_COOLEY_TABLETOP_EXPLANATION,CLAY_COOLEY_TABLETOP_CTA_LINES,CLAY_COOLEY_WELCOME_HEADLINE} from './signage';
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
  it('offers both Clay Cooley signs only to Richardson and retains every standard sign',()=>{const richardson=signTemplates(RICHARDSON_SIGNAGE_DEALER,'Clay Cooley Volkswagen of Richardson','logo-url');expect(richardson[0]?.name).toBe(CLAY_COOLEY_TABLETOP_NAME);expect(richardson[1]?.name).toBe(CLAY_COOLEY_WELCOME_DESK_NAME);expect(richardson).toHaveLength(8);const other=signTemplates('another-dealership','Other Dealer','logo-url');expect(other).toHaveLength(6);expect(other.some(t=>t.design.layout?.startsWith('clay-cooley-'))).toBe(false);});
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
