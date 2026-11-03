import QRCode from 'qrcode';
import { PDFDocument } from 'pdf-lib';
import { fieldText,paginate,validateTemplate,type PrintItem,type Template,type Snapshot } from './model';
const mm=72/25.4;
const ink='#000000',paper='#ffffff'; // Fixed QR ink/paper contract: high contrast, no theming.
const accents:Record<string,string>={orange:'#E8772E',graphite:'#25282B',green:'#17744A'};
export async function qrSvg(target:string,test=false):Promise<string> {
 const raw=await QRCode.toString(target,{type:'svg',errorCorrectionLevel:'M',margin:4,color:{dark:ink,light:paper}});
 if(!test)return raw;
 return raw.replace('<svg ', '<svg data-mode="TEST" ').replace('</svg>','<text x="50%" y="98%" text-anchor="middle" font-size="2" fill="#000000">TEST — NOT PRODUCTION</text></svg>');
}
export async function qrPng(target:string,test=false):Promise<string> {
 const raw=await QRCode.toDataURL(target,{width:1200,errorCorrectionLevel:'M',margin:4,color:{dark:ink,light:paper}});
 if(!test)return raw;
 const image=await loadImage(raw);const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=1260;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');ctx.fillStyle=paper;ctx.fillRect(0,0,1200,1260);ctx.drawImage(image,0,0);ctx.fillStyle=ink;ctx.font='bold 32px Arial';ctx.textAlign='center';ctx.fillText('TEST — NOT PRODUCTION',600,1240);return canvas.toDataURL('image/png');
}
async function loadImage(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Image could not be rendered'));img.src=src;});}
function wrap(ctx:CanvasRenderingContext2D,text:string,width:number):string[]{const lines:string[]=[];let line='';for(const word of text.split(' ')){if(ctx.measureText(line+(line?' ':'')+word).width<=width){line+=(line?' ':'')+word;continue;}if(line){lines.push(line);line='';}if(ctx.measureText(word).width<=width){line=word;continue;}for(const char of word){if(ctx.measureText(line+char).width>width&&line){lines.push(line);line=char;}else line+=char;}}if(line)lines.push(line);return lines;}
export async function renderLabel(t:Template,item:PrintItem,test=false):Promise<HTMLCanvasElement>{
 const errs=validateTemplate(t);if(test&&t.qrY+t.qrSize>t.height-8)errs.push('TEST footer requires 8 mm clear below QR.');if(errs.length)throw Error(errs.join(' '));
 await document.fonts.ready;
 const scale=300/25.4;const canvas=document.createElement('canvas');canvas.width=Math.round(t.width*scale);canvas.height=Math.round(t.height*scale);const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
 ctx.scale(scale,scale);ctx.fillStyle=paper;ctx.fillRect(0,0,t.width,t.height);ctx.fillStyle=accents[t.accent]??accents['graphite']??ink;ctx.fillRect(0,0,t.width,1.5);
 const qr=await loadImage(await QRCode.toDataURL(item.destination,{width:1500,margin:4,errorCorrectionLevel:'M',color:{dark:ink,light:paper}}));
 ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,t.qrX,t.qrY,t.qrSize,t.qrSize);ctx.imageSmoothingEnabled=true;
 let y=t.textY;const maxY=t.height-(test?9:3);const x=t.textX;const width=t.textWidth;
 if(t.logo){const image=await loadImage(t.logo);const h=Math.min(12,width*image.height/image.width);ctx.drawImage(image,x,y,h*image.width/image.height,h);y+=h+2;}
 ctx.fillStyle=ink;const font=t.fontSize*25.4/72;ctx.font=`700 ${font}px "${t.font}", Arial`;ctx.textBaseline='top';
 for(const line of wrap(ctx,item.title||'Vehicle',width)){if(y+font*1.2>maxY)throw Error('Vehicle title does not fit. Increase sticker/text space or reduce font.');ctx.fillText(line,x,y);y+=font*1.2;}
 y+=2;ctx.font=`${Math.max(2.3,font*0.7)}px "${t.font}", Arial`;
 for(const field of t.fields){const text=fieldText(item,field);if(!text)continue;for(const line of wrap(ctx,text,width)){if(y+font>maxY)throw Error('Text does not fit. Increase sticker/text space or reduce fields/font.');ctx.fillText(line,x,y);y+=font;}}
 if(t.photo&&y+20<maxY){const image=await loadImage(t.photo);const h=Math.min(45,maxY-y-12,width*image.height/image.width);ctx.drawImage(image,x,y,h*image.width/image.height,h);y+=h+2;}
 ctx.font=`700 ${Math.max(2.4,font*0.75)}px "${t.font}", Arial`;
 for(const line of wrap(ctx,t.cta,width)){if(y+font>maxY)throw Error('Text does not fit. Increase sticker/text space or reduce fields/font.');ctx.fillText(line,x,y);y+=font;}
 if(test){ctx.fillStyle=paper;ctx.fillRect(0,t.height-8,t.width,8);ctx.fillStyle=ink;ctx.font='bold 3px Arial';ctx.textAlign='center';ctx.fillText('TEST · NOT FOR PRODUCTION',t.width/2,t.height-5);}
 return canvas;
}
export async function createPdf(snapshot:Snapshot,test=false):Promise<Uint8Array>{
 const pages=paginate(snapshot.items,snapshot.template,snapshot.layout);const doc=await PDFDocument.create();
 for(const entries of pages){const page=doc.addPage([215.9*mm,279.4*mm]);for(const entry of entries){const canvas=await renderLabel(snapshot.template,entry.item,test);const image=await doc.embedPng(canvas.toDataURL('image/png'));page.drawImage(image,{x:entry.x*mm,y:(279.4-entry.y-snapshot.template.height)*mm,width:snapshot.template.width*mm,height:snapshot.template.height*mm});}}
 doc.setTitle(`${test?'TEST ':''}${snapshot.template_name} v${snapshot.template_version}`);return doc.save();
}
export function downloadBlob(name:string,body:Blob){const url=URL.createObjectURL(body);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
