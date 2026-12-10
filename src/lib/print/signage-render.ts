import QRCode from 'qrcode';
import {SIGN_SIZES,signErrors,type SignDesign,clayCooleySignText,CLAY_COOLEY_TABLETOP_PROMPT,CLAY_COOLEY_TABLETOP_EXPLANATION,CLAY_COOLEY_TABLETOP_CTA_LINES,CLAY_COOLEY_WELCOME_HEADLINE} from './signage';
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
export async function renderSign(design:SignDesign,target:string,test:boolean,dpi=90){const s=clayCooleySignText(design);const errors=signErrors(s);if(errors.length)throw Error(errors.join(' '));await document.fonts.ready;const p=SIGN_SIZES[s.size];const c=document.createElement('canvas');c.width=Math.round(p.width*dpi);c.height=Math.round(p.height*dpi);const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');const w=100,h=p.height/p.width*100;ctx.scale(c.width/100,c.width/100);
  const css=getComputedStyle(document.documentElement);const paper=css.getPropertyValue('--print-paper').trim();const ink=css.getPropertyValue('--print-ink').trim();
  if(s.layout==='clay-cooley-tabletop'){await renderClayCooley(ctx,s,target,test,paper,css.getPropertyValue('--print-navy').trim(),h);return c;}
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
