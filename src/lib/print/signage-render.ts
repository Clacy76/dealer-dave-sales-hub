import QRCode from 'qrcode';
import {SIGN_SIZES,signErrors,type SignDesign} from './signage';
const image=(src:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.crossOrigin='anonymous';img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Sign image failed to load.'));img.src=src;});
function lines(ctx:CanvasRenderingContext2D,text:string,width:number){const result:string[]=[];let line='';for(const word of text.split(/\s+/)){if(ctx.measureText(`${line} ${word}`).width>width&&line){result.push(line);line='';}line+=(line?' ':'')+word;}if(line)result.push(line);return result;}
function fitted(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,w:number,h:number,max:number){let fs=max;let ls:string[]=[];while(fs>0.8){ctx.font=`700 ${fs}px Archivo, Arial`;ls=lines(ctx,text,w);if(ls.length*fs*1.22<=h&&ls.every(l=>ctx.measureText(l).width<=w))break;fs-=0.3;}if(fs<=0.8)throw Error('Text cannot fit. Shorten it.');ctx.textAlign='center';ctx.textBaseline='top';ls.forEach((l,i)=>ctx.fillText(l,x+w/2,y+i*fs*1.22));}
export async function renderSign(s:SignDesign,target:string,test:boolean,dpi=90){const errors=signErrors(s);if(errors.length)throw Error(errors.join(' '));await document.fonts.ready;const p=SIGN_SIZES[s.size];const c=document.createElement('canvas');c.width=Math.round(p.width*dpi);c.height=Math.round(p.height*dpi);const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');const w=100,h=p.height/p.width*100;ctx.scale(c.width/100,c.width/100);
  const css=getComputedStyle(document.documentElement);const paper=css.getPropertyValue('--print-paper').trim();const ink=css.getPropertyValue('--print-ink').trim();const accent=css.getPropertyValue(`--print-${s.accent}`).trim();
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);ctx.fillStyle=accent;ctx.fillRect(0,0,w,2);ctx.fillRect(0,h-2,w,2);
  if(s.logo){const im=await image(s.logo);const scale=Math.min(24/im.width,10/im.height);ctx.drawImage(im,(100-im.width*scale)/2,5,im.width*scale,im.height*scale);}
  ctx.fillStyle=ink;fitted(ctx,s.dealer,6,h*.12,88,h*.06,4.2);fitted(ctx,s.headline,6,h*.21,88,h*.14,7.5);
  if(s.background){const im=await image(s.background);const bh=h*.12,by=h*.36;const r=Math.max(88/im.width,bh/im.height);ctx.save();ctx.beginPath();ctx.rect(6,by,88,bh);ctx.clip();ctx.drawImage(im,50-im.width*r/2,by+bh/2-im.height*r/2,im.width*r,im.height*r);ctx.restore();}
  fitted(ctx,s.cta,6,h*.50,88,h*.09,4.5);
  const qr=await image(await QRCode.toDataURL(target,{width:2000,margin:4,errorCorrectionLevel:'M',color:{dark:'#000000',light:'#ffffff'}}));ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,s.qrX,s.qrY/100*h,s.qrSize,s.qrSize);ctx.imageSmoothingEnabled=true;
  ctx.fillStyle=ink;fitted(ctx,'Powered by DealerIQ',5,h-7,90,3,1.8);
  if(test){ctx.fillStyle=paper;ctx.fillRect(0,h-12,100,4);ctx.fillStyle=ink;fitted(ctx,'TEST · NOT FOR PRODUCTION',5,h-12,90,4,2.4);}
  return c;
}