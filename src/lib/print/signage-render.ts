import QRCode from 'qrcode';
import {signPaper,signErrors,type SignDesign,clayCooleySignText,CLAY_COOLEY_TABLETOP_PROMPT,CLAY_COOLEY_TABLETOP_EXPLANATION,CLAY_COOLEY_TABLETOP_CTA_LINES,CLAY_COOLEY_WELCOME_HEADLINE,serviceSignLayout,SERVICE_SIGN_LAYOUTS,SERVICE_SIGN_GEOMETRY,CLAY_COOLEY_SERVICE_ASK,safePanelColor,type ServiceSignLayout,isPostcard,POSTCARD_GEOMETRY,SERVICE_POSTCARD_TAG,SERVICE_POSTCARD_BACK_LABEL,SERVICE_POSTCARD_BACK_LINES,SERVICE_POSTCARD_FOOT,SERVICE_POSTCARD_PROOF} from './signage';
const image=(src:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.crossOrigin='anonymous';img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Sign image failed to load.'));img.src=src;});
function lines(ctx:CanvasRenderingContext2D,text:string,width:number){const result:string[]=[];for(const paragraph of text.split('\n')){let line='';for(const word of paragraph.split(/\s+/)){if(ctx.measureText(`${line} ${word}`).width>width&&line){result.push(line);line='';}line+=(line?' ':'')+word;}if(line)result.push(line);}return result;}
type FitOptions={weight?:number;italic?:boolean;family?:string;lineHeight?:number};
function fitted(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,w:number,h:number,max:number,options:FitOptions={}){const {weight=700,italic=false,family='Archivo, Arial',lineHeight=1.22}=options;let fs=max;let ls:string[]=[];while(fs>0.8){ctx.font=`${italic?'italic ':''}${weight} ${fs}px ${family}`;ls=lines(ctx,text,w);if(ls.length*fs*lineHeight<=h&&ls.every(l=>ctx.measureText(l).width<=w))break;fs-=0.3;}if(fs<=0.8)throw Error('Text cannot fit. Shorten it.');ctx.textAlign='center';ctx.textBaseline='top';ls.forEach((l,i)=>ctx.fillText(l,x+w/2,y+i*fs*lineHeight));}
function rule(ctx:CanvasRenderingContext2D,y:number){ctx.fillRect(11.5,y,77,0.32);}
async function qrImage(target:string){return image(await QRCode.toDataURL(target,{width:2000,margin:4,errorCorrectionLevel:'M',color:{dark:'#000000',light:'#ffffff'}}));}
async function renderClayCooley(ctx:CanvasRenderingContext2D,s:SignDesign,target:string,test:boolean,paper:string,navy:string,h:number){
 const top=h*.317;ctx.fillStyle=paper;ctx.fillRect(0,0,100,h);ctx.fillStyle=navy;ctx.fillRect(0,0,100,top);
 if(s.brandLogo){const im=await image(s.brandLogo);const scale=Math.min(20/im.width,15.5/im.height);const dw=im.width*scale,dh=im.height*scale;ctx.drawImage(im,(100-dw)/2,1.1,dw,dh);}
 ctx.fillStyle=paper;const headline=s.headline.toUpperCase()==='WAITING ON YOUR CAR?'?'WAITING ON\nYOUR CAR?':s.headline.toUpperCase();fitted(ctx,headline,7,h*.151,86,h*.145,10,{weight:800,lineHeight:1.08});
 ctx.fillStyle=navy;fitted(ctx,'Meet your next one.',7,h*.331,86,h*.052,6.2,{italic:true,weight:800,lineHeight:1.08});
 fitted(ctx,CLAY_COOLEY_TABLETOP_PROMPT,12,h*.397,76,h*.071,4.1,{weight:600,lineHeight:1.12});
 rule(ctx,h*.484);fitted(ctx,CLAY_COOLEY_TABLETOP_EXPLANATION,12,h*.497,76,h*.075,5.3,{weight:800,lineHeight:1.05});rule(ctx,h*.593);
 const qr=await qrImage(target);ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,s.qrX,s.qrY/100*h,s.qrSize,s.qrSize);ctx.imageSmoothingEnabled=true;
 ctx.fillStyle=navy;ctx.fillRect(47.2,h*.62,0.45,h*.155);fitted(ctx,s.cta.toUpperCase()==='SCAN TO TALK TO D.A.V.E.'?CLAY_COOLEY_TABLETOP_CTA_LINES:s.cta.toUpperCase(),53,h*.62,40,h*.158,7.2,{weight:800,lineHeight:1.08});
 rule(ctx,h*.805);const dealer=s.dealer==='Clay Cooley Volkswagen of Richardson'?'Clay Cooley Volkswagen\nof Richardson':s.dealer;fitted(ctx,dealer,7,h*.823,86,h*.084,5.3,{weight:800,lineHeight:1.05});
 fitted(ctx,test?'TEST · NOT FOR PRODUCTION':'Powered by DealerIQ',10,h*.93,80,h*.032,2.3,{italic:!test,weight:test?800:600,lineHeight:1.05});
}
async function renderClayCooleyWelcome(ctx:CanvasRenderingContext2D,s:SignDesign,target:string,test:boolean,paper:string,navy:string,h:number){
 const top=h*.317;ctx.fillStyle=paper;ctx.fillRect(0,0,100,h);ctx.fillStyle=navy;ctx.fillRect(0,0,100,top);
 if(s.brandLogo){const im=await image(s.brandLogo);const scale=Math.min(20/im.width,15.5/im.height);const dw=im.width*scale,dh=im.height*scale;ctx.drawImage(im,(100-dw)/2,1.1,dw,dh);}
 const dealer=s.dealer==='Clay Cooley Volkswagen of Richardson'?'CLAY COOLEY\nVOLKSWAGEN OF RICHARDSON':s.dealer.toUpperCase();const headline=`${s.headline.toUpperCase()}\n${dealer}`;
 ctx.fillStyle=paper;fitted(ctx,headline,5,h*.151,90,h*.145,7.2,{weight:800,lineHeight:1.02});
 ctx.fillStyle=navy;fitted(ctx,CLAY_COOLEY_WELCOME_HEADLINE,5,h*.331,90,h*.08,9.5,{weight:800,lineHeight:1.02});
 fitted(ctx,'Your automotive virtual expert.',10,h*.415,80,h*.04,4.1,{weight:600,lineHeight:1.05});rule(ctx,h*.454);
 fitted(ctx,'Explore vehicles. Ask questions.\nFind your next drive.',8,h*.467,84,h*.10,5.6,{weight:800,lineHeight:1.12});
 const qr=await qrImage(target);ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,s.qrX,s.qrY/100*h,s.qrSize,s.qrSize);ctx.imageSmoothingEnabled=true;
 ctx.fillStyle=navy;fitted(ctx,s.cta.toUpperCase(),7,h*.855,86,h*.065,7.6,{weight:800,lineHeight:1.02});
 fitted(ctx,test?'TEST · NOT FOR PRODUCTION':'Powered by DealerIQ',10,h*.93,80,h*.032,2.3,{italic:!test,weight:test?800:600,lineHeight:1.05});
}
/** Shared Richardson service sign (lounge and check-in variants); every vertical position is a fraction of page height so 5 × 7 and Letter keep the same proportions. */
async function renderClayCooleyService(ctx:CanvasRenderingContext2D,s:SignDesign,layout:ServiceSignLayout,target:string,test:boolean,paper:string,navy:string,h:number){
 const logo=s.brandLogo?await image(s.brandLogo).catch(()=>null):null;
 const g=SERVICE_SIGN_GEOMETRY,v=SERVICE_SIGN_LAYOUTS[layout];ctx.fillStyle=paper;ctx.fillRect(0,0,100,h);ctx.fillStyle=navy;ctx.fillRect(0,0,100,h*g.navyEnd);
 if(logo){const scale=Math.min(40/logo.width,h*g.logoMaxHeight/logo.height);const dw=logo.width*scale,dh=logo.height*scale;ctx.drawImage(logo,(100-dw)/2,h*g.logoTop,dw,dh);}
 // No logo on file (or it failed to load): the dealership's own name stands in, never another store's mark.
 else if(!layout.startsWith('clay-cooley-')){ctx.fillStyle=paper;fitted(ctx,s.dealer,10,h*(g.logoTop+.03),80,h*(g.logoMaxHeight-.04),h*.04,{weight:800,lineHeight:1.08});}
 ctx.fillStyle=paper;fitted(ctx,v.label,10,h*g.labelTop,80,h*g.labelHeight,h*.024,{weight:700,lineHeight:1.05});
 const headline=s.headline.trim().toUpperCase()===v.headline.toUpperCase()?v.lines.split('\n'):null;
 if(headline){let fs=h*g.headlineHeight;const font=()=>{ctx.font=`800 ${fs}px Archivo, Arial`;};font();while(fs>0.8&&headline.some(l=>ctx.measureText(l).width>88)){fs-=0.2;font();}ctx.textAlign='center';ctx.textBaseline='top';headline.forEach((l,i)=>ctx.fillText(l,50,h*(g.headlineTops[i]??g.headlineTops[0])));}
 else fitted(ctx,s.headline.toUpperCase(),6,h*g.headlineTops[0],88,h*(g.headlineTops[1]+g.headlineHeight-g.headlineTops[0]),h*g.headlineHeight,{weight:800,lineHeight:1.08});
 fitted(ctx,CLAY_COOLEY_SERVICE_ASK,10,h*g.askTop,80,h*g.askHeight,h*.046,{weight:700,lineHeight:1.05});
 ctx.fillStyle=navy;const cw=Math.min(82,h*.58);fitted(ctx,s.copy?.trim()||v.copy,(100-cw)/2,h*g.copyTop,cw,h*g.copyHeight,h*.036,{weight:600,lineHeight:1.16});
 if(test)fitted(ctx,'TEST · NOT FOR PRODUCTION',10,h*g.testTop,80,h*g.testHeight,h*.02,{weight:800,lineHeight:1.05});
 const qr=await qrImage(target);ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,s.qrX,s.qrY/100*h,s.qrSize,s.qrSize);ctx.imageSmoothingEnabled=true;
 ctx.fillStyle=navy;fitted(ctx,s.cta.toUpperCase(),8,h*g.scanTop,84,h*g.scanHeight,h*.034,{weight:800,lineHeight:1.02});
 const dealer=s.dealer==='Clay Cooley Volkswagen of Richardson'?['Clay Cooley','Volkswagen of Richardson']:[s.dealer];
 if(dealer.length===2)dealer.forEach((l,i)=>fitted(ctx,l,8,h*(g.dealerTops[i]??g.dealerTops[0]),84,h*g.dealerHeight,h*.024,{weight:i?600:800,lineHeight:1.02}));
 else fitted(ctx,s.dealer,8,h*g.dealerTops[0],84,h*(g.dealerTops[1]+g.dealerHeight-g.dealerTops[0]),h*.024,{weight:800,lineHeight:1.05});
}
/** Left-aligned single line that shrinks until it fits its width. */
function leftLine(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,size:number,weight=800){let fs=size;const font=()=>{ctx.font=`${weight} ${fs}px Archivo, Arial`;};font();while(fs>0.8&&ctx.measureText(text).width>width){fs-=0.15;font();}if(fs<=0.8)throw Error('Text cannot fit. Shorten it.');ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText(text,x,y);return fs;}
type PostcardColors={dark:string;band:string;cream:string;orange:string;brown:string;muted:string};
/** Postcard front: headline on the store's dark panel, the supplied photo on the right, dealer lockup along the bottom. */
async function renderPostcardFront(ctx:CanvasRenderingContext2D,s:SignDesign,c:PostcardColors,h:number){
 const g=POSTCARD_GEOMETRY,band=h*g.bandTop;ctx.fillStyle=c.dark;ctx.fillRect(0,0,100,h);
 const photo=s.photo?await image(s.photo).catch(()=>null):null,logo=s.brandLogo?await image(s.brandLogo).catch(()=>null):null;
 const pw=100-g.photoLeft;
 if(photo){const scale=Math.max(pw/photo.width,band/photo.height),sw=pw/scale,sh=band/scale;ctx.drawImage(photo,photo.width-sw,(photo.height-sh)/2,sw,sh,g.photoLeft,0,pw,band);}
 // No photo for this store: a plain panel in the band color, never another store's picture.
 else{ctx.fillStyle=c.band;ctx.fillRect(g.photoLeft,0,pw,band);ctx.fillStyle=c.orange;ctx.fillRect(g.photoLeft,0,.5,band);if(logo){const scale=Math.min((pw-14)/logo.width,band*.5/logo.height);ctx.drawImage(logo,g.photoLeft+(pw-logo.width*scale)/2,(band-logo.height*scale)/2,logo.width*scale,logo.height*scale);}}
 ctx.fillStyle=c.orange;ctx.fillRect(5,h*.062,29.6,h*.073);ctx.fillStyle=c.dark;leftLine(ctx,SERVICE_POSTCARD_TAG,6.9,h*.082,26,h*.036);
 const cut=s.headline.indexOf('. '),big=(cut>0?s.headline.slice(0,cut+1):s.headline).trim(),sub=cut>0?s.headline.slice(cut+2).trim():'';
 const tw=g.photoLeft-g.textLeft-3;ctx.fillStyle=c.cream;
 const words=big.split(/\s+/).slice(0,3);let fs=h*.165;const font=()=>{ctx.font=`800 ${fs}px Archivo, Arial`;};font();while(fs>0.8&&words.some(w=>ctx.measureText(w).width>tw)){fs-=0.2;font();}
 ctx.textAlign='left';ctx.textBaseline='top';words.forEach((w,i)=>ctx.fillText(w,g.textLeft-.3,h*.185+i*fs*.98));
 if(sub){let ss=h*.082,ls:string[]=[];for(;;){ctx.font=`800 ${ss}px Archivo, Arial`;ls=lines(ctx,sub,tw);if((ls.length<=2&&ls.every(l=>ctx.measureText(l).width<=tw))||ss<=0.8)break;ss-=0.15;}if(ss<=0.8)throw Error('Text cannot fit. Shorten it.');ls.forEach((l,i)=>ctx.fillText(l,g.textLeft,h*.565+i*ss*1.16));}
 ctx.fillStyle=c.band;ctx.fillRect(0,band,100,h-band);
 let x=5;if(logo){const lh=h*.088,lw=logo.width*lh/logo.height;ctx.drawImage(logo,x,band+(h-band-lh)/2,lw,lh);x+=lw+2.6;}
 ctx.fillStyle=c.cream;const split=s.dealer==='Clay Cooley Volkswagen of Richardson'?['CLAY COOLEY VOLKSWAGEN','OF RICHARDSON']:[s.dealer.toUpperCase()];
 if(split.length===2){leftLine(ctx,split[0]??'',x,h*.878,74-x,h*.034);leftLine(ctx,split[1]??'',x,h*.928,74-x,h*.025,600);}else leftLine(ctx,split[0]??'',x,h*.9,74-x,h*.034);
 ctx.strokeStyle=c.orange;ctx.lineWidth=.28;ctx.beginPath();const ay=band+(h-band)/2;ctx.moveTo(80.5,ay);ctx.lineTo(91.6,ay);ctx.moveTo(90,ay-1.4);ctx.lineTo(91.6,ay);ctx.lineTo(90,ay+1.4);ctx.stroke();
}
/** Postcard back: three short lines, the QR square and the scan button. A proof shows a marked placeholder instead of any scannable code. */
async function renderPostcardBack(ctx:CanvasRenderingContext2D,s:SignDesign,target:string,test:boolean,c:PostcardColors,paper:string,ink:string,h:number){
 const g=POSTCARD_GEOMETRY,x=g.textLeft;ctx.fillStyle=c.cream;ctx.fillRect(0,0,100,h);ctx.fillStyle=c.orange;ctx.fillRect(0,0,100,h*.04);
 ctx.fillStyle=c.brown;leftLine(ctx,SERVICE_POSTCARD_BACK_LABEL,x,h*.105,g.textMaxWidth,h*.04);
 ctx.globalAlpha=.3;ctx.fillRect(x,h*.178,100-2*x-.5,.12);ctx.fillRect(x,h*g.ruleTop,100-2*x-.5,.12);ctx.globalAlpha=1;
 ctx.fillStyle=c.dark;SERVICE_POSTCARD_BACK_LINES.split('\n').forEach((l,i)=>leftLine(ctx,l,x-.3,h*(.225+i*.145),g.textMaxWidth,h*.138));
 ctx.fillStyle=c.orange;ctx.fillRect(x,h*.665,10.8,h*.014);
 const copy=(s.copy?.trim()||'').split('\n');ctx.fillStyle=c.dark;if(copy[0])leftLine(ctx,copy[0],x,h*.74,g.textMaxWidth,h*.039);ctx.fillStyle=c.muted;if(copy[1])leftLine(ctx,copy.slice(1).join(' '),x,h*.802,g.textMaxWidth,h*.037,500);
 ctx.fillStyle=c.brown;leftLine(ctx,SERVICE_POSTCARD_FOOT,x,h*.915,50,h*.031);
 const qy=h*g.qrTop;ctx.fillStyle=paper;ctx.fillRect(g.qrX,qy,g.qrSize,g.qrSize);
 if(test){
  // Proof: corner marks and a label only. Nothing here can be scanned.
  ctx.strokeStyle=c.dark;ctx.lineWidth=.3;const e=g.qrX+g.qrSize,b=qy+g.qrSize,k=4;ctx.beginPath();for(const [cx,cy,dx,dy] of [[g.qrX,qy,1,1],[e,qy,-1,1],[g.qrX,b,1,-1],[e,b,-1,-1]] as const){ctx.moveTo(cx+dx*k,cy);ctx.lineTo(cx,cy);ctx.lineTo(cx,cy+dy*k);}ctx.stroke();
  ctx.fillStyle=c.dark;ctx.textAlign='center';ctx.textBaseline='top';ctx.font=`800 ${h*.036}px Archivo, Arial`;ctx.fillText('SERVICE QR',g.qrX+g.qrSize/2,qy+g.qrSize*.44);ctx.fillStyle=c.muted;ctx.font=`700 ${h*.026}px Archivo, Arial`;ctx.fillText('GOES HERE',g.qrX+g.qrSize/2,qy+g.qrSize*.58);
  ctx.fillStyle=c.muted;leftLine(ctx,SERVICE_POSTCARD_PROOF,57.5,h*.922,37,h*.024);
 }else{const qr=await qrImage(target);ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,g.qrX,qy,g.qrSize,g.qrSize);ctx.imageSmoothingEnabled=true;ctx.fillStyle=ink;}
 const by=h*g.buttonTop,bh=h*g.buttonHeight;ctx.fillStyle=c.orange;ctx.fillRect(g.qrX,by,g.qrSize,bh);ctx.fillStyle=c.dark;let fs=h*.031;const label=s.cta.toUpperCase();const font=()=>{ctx.font=`800 ${fs}px Archivo, Arial`;};font();while(fs>0.8&&ctx.measureText(label).width>g.qrSize-3){fs-=0.1;font();}if(fs<=0.8)throw Error('Text cannot fit. Shorten it.');ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,g.qrX+g.qrSize/2,by+bh/2);
}
/** Every printed side of a design, in order. Ordinary signs have one; the postcard has a front and a back. */
export async function renderSignPages(design:SignDesign,target:string,test:boolean,dpi=90):Promise<HTMLCanvasElement[]>{
 if(!isPostcard(design))return [await renderSign(design,target,test,dpi)];
 const s=clayCooleySignText(design);const errors=signErrors(s);if(errors.length)throw Error(errors.join(' '));await document.fonts.ready;const p=signPaper(s),h=p.height/p.width*100;
 const css=getComputedStyle(document.documentElement),v=(n:string)=>css.getPropertyValue(n).trim();
 const c:PostcardColors={dark:safePanelColor(s.panel)||v('--print-postcard-dark'),band:v('--print-postcard-band'),cream:v('--print-postcard-cream'),orange:v('--print-postcard-orange'),brown:v('--print-postcard-brown'),muted:v('--print-postcard-muted')};
 const side=()=>{const el=document.createElement('canvas');el.width=Math.round(p.width*dpi);el.height=Math.round(p.height*dpi);const ctx=el.getContext('2d');if(!ctx)throw Error('Canvas unavailable');ctx.scale(el.width/100,el.width/100);return {el,ctx};};
 const front=side(),back=side();await renderPostcardFront(front.ctx,s,c,h);await renderPostcardBack(back.ctx,s,target,test,c,v('--print-paper'),v('--print-ink'),h);
 return [front.el,back.el];
}
export async function renderSign(design:SignDesign,target:string,test:boolean,dpi=90){if(isPostcard(design)){const [front]=await renderSignPages(design,target,test,dpi);if(!front)throw Error('Canvas unavailable');return front;}const s=clayCooleySignText(design);const errors=signErrors(s);if(errors.length)throw Error(errors.join(' '));await document.fonts.ready;const p=signPaper(s);const c=document.createElement('canvas');c.width=Math.round(p.width*dpi);c.height=Math.round(p.height*dpi);const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');const w=100,h=p.height/p.width*100;ctx.scale(c.width/100,c.width/100);
  const css=getComputedStyle(document.documentElement);const paper=css.getPropertyValue('--print-paper').trim();const ink=css.getPropertyValue('--print-ink').trim();
  if(s.layout==='clay-cooley-tabletop'){await renderClayCooley(ctx,s,target,test,paper,css.getPropertyValue('--print-navy').trim(),h);return c;}
  {const service=serviceSignLayout(s);if(service){const navy=css.getPropertyValue('--print-navy').trim();
   // Richardson's saved originals stay navy; the standard variants use the store's own safe brand color, then a chosen sign color, then neutral navy.
   const panel=service.startsWith('clay-cooley-')?navy:safePanelColor(s.panel)||(s.accent==='blue'?navy:css.getPropertyValue(`--print-${s.accent}`).trim());
   await renderClayCooleyService(ctx,s,service,target,test,paper,panel,h);return c;}}
  if(s.layout==='clay-cooley-welcome-desk'){await renderClayCooleyWelcome(ctx,s,target,test,paper,css.getPropertyValue('--print-navy').trim(),h);return c;}
  const accent=css.getPropertyValue(`--print-${s.accent}`).trim();
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);ctx.fillStyle=accent;ctx.fillRect(0,0,w,2);ctx.fillRect(0,h-2,w,2);
  if(s.logo){const im=await image(s.logo);const scale=Math.min(24/im.width,10/im.height);ctx.drawImage(im,(100-im.width*scale)/2,5,im.width*scale,im.height*scale);}
  ctx.fillStyle=ink;fitted(ctx,s.dealer,6,h*.12,88,h*.06,4.2);fitted(ctx,s.headline,6,h*.21,88,h*.14,7.5);
  if(s.background){const im=await image(s.background);const bh=h*.12,by=h*.36;const r=Math.max(88/im.width,bh/im.height);ctx.save();ctx.beginPath();ctx.rect(6,by,88,bh);ctx.clip();ctx.drawImage(im,50-im.width*r/2,by+bh/2-im.height*r/2,im.width*r,im.height*r);ctx.restore();}
  fitted(ctx,s.cta,6,h*.50,88,h*.09,4.5);
  const qr=await qrImage(target);ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,s.qrX,s.qrY/100*h,s.qrSize,s.qrSize);ctx.imageSmoothingEnabled=true;
  ctx.fillStyle=ink;fitted(ctx,'Powered by DealerIQ',5,h-7,90,3,1.8);
  if(test){ctx.fillStyle=paper;ctx.fillRect(0,h-12,100,4);ctx.fillStyle=ink;fitted(ctx,'TEST · NOT FOR PRODUCTION',5,h-12,90,4,2.4);}
  return c;
}
