import {fitText,MIN_FIT_PT} from './fit';
import QRCode from 'qrcode';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { fieldText,paginate,validateTemplate,validateDesign,effectiveBleed,DESIGN_FIELDS,type PrintItem,type Template,type Snapshot,type Layout,type DesignElement } from './model';
import { currentAssistantText } from '@/lib/assistant-brand';
import { addendumTotals,CATEGORY_LABELS,type LineItem } from './addendum';
const mm=72/25.4;
const ink='#000000',paper='#ffffff'; // Fixed QR ink/paper contract: high contrast, no theming.
function printAccent(name:string){const key=['orange','graphite','green','blue','red'].includes(name)?name:'graphite';return getComputedStyle(document.documentElement).getPropertyValue(`--print-${key}`).trim()||ink;}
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
/** Saved designs print the current assistant name; the stored template and snapshot are not rewritten. */
export function currentName(t:Template):Template{return {...t,cta:currentAssistantText(t.cta),...(t.elements?{elements:t.elements.map(e=>e.text?{...e,text:currentAssistantText(e.text)}:e)}:{})};}
export async function renderLabel(t:Template,item:PrintItem,test=false):Promise<HTMLCanvasElement>{
 t=currentName(t);
 const errs=validateTemplate(t);if(test&&t.qrY+t.qrSize>t.height-8)errs.push('TEST footer requires 8 mm clear below QR.');if(errs.length)throw Error(errs.join(' '));
 await document.fonts.ready;
 const scale=300/25.4;const canvas=document.createElement('canvas');canvas.width=Math.round(t.width*scale);canvas.height=Math.round(t.height*scale);const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
 ctx.scale(scale,scale);ctx.fillStyle=paper;ctx.fillRect(0,0,t.width,t.height);ctx.fillStyle=printAccent(t.accent);ctx.fillRect(0,0,t.width,1.5);
 const qr=await loadImage(await QRCode.toDataURL(item.destination,{width:1500,margin:4,errorCorrectionLevel:'M',color:{dark:ink,light:paper}}));
 ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,t.qrX,t.qrY,t.qrSize,t.qrSize);ctx.imageSmoothingEnabled=true;
 let y=t.textY;const maxY=t.height-(test?9:3);const x=t.textX;const width=t.textWidth;
 if(t.logo){const image=await loadImage(t.logo);const h=Math.min(12,width*image.height/image.width);ctx.drawImage(image,x,y,h*image.width/image.height,h);y+=h+2;}
 ctx.fillStyle=ink;const font=t.fontSize*25.4/72;ctx.font=`700 ${font}px "${t.font}", Arial`;ctx.textBaseline='top';
 for(const line of wrap(ctx,item.title||'Vehicle',width)){if(y+font*1.2>maxY)throw Error('Vehicle title does not fit. Increase sticker/text space or reduce font.');ctx.fillText(line,x,y);y+=font*1.2;}
 y+=2;ctx.font=`${Math.max(2.3,font*0.7)}px "${t.font}", Arial`;
 {const fpx=Math.max(2.3,font*0.7);const measure=(s:string,p:number)=>{ctx.font=`${p*25.4/72}px "${t.font}", Arial`;return ctx.measureText(s).width;};
 for(const field of t.fields){const text=fieldText(item,field);if(!text)continue;const r=fitText(measure,[text],fpx*72/25.4,width,maxY-y,1.43);if(!r.ok)throw Error(`${text} cannot fit even at ${MIN_FIT_PT} pt. A manager should give this template more text space under Template settings; the value is never shortened.`);const p=r.pt*25.4/72;ctx.font=`${p}px "${t.font}", Arial`;for(const line of r.lines){ctx.fillText(line,x,y);y+=p*1.43;}}}
 if(t.photo&&y+20<maxY){const image=await loadImage(t.photo);const h=Math.min(45,maxY-y-12,width*image.height/image.width);ctx.drawImage(image,x,y,h*image.width/image.height,h);y+=h+2;}
 ctx.font=`700 ${Math.max(2.4,font*0.75)}px "${t.font}", Arial`;
 for(const line of wrap(ctx,t.cta,width)){if(y+font>maxY)throw Error('Text does not fit. Increase sticker/text space or reduce fields/font.');ctx.fillText(line,x,y);y+=font;}
 if(test){ctx.fillStyle=paper;ctx.fillRect(0,t.height-8,t.width,8);ctx.fillStyle=ink;ctx.font='bold 3px Arial';ctx.textAlign='center';ctx.fillText('TEST · NOT FOR PRODUCTION',t.width/2,t.height-5);}
 return canvas;
}
export async function renderAny(t:Template,item:PrintItem,test=false,bleed=0):Promise<HTMLCanvasElement>{return t.elements?.length?renderDesign(t,item,test,bleed):renderLabel(t,item,test);}
const usd=(n:number|null)=>n===null?'Not provided':n.toLocaleString('en-US',{style:'currency',currency:'USD'});
function fit(ctx:CanvasRenderingContext2D,lines:string[],x:number,y:number,w:number,h:number,lh:number,align:'left'|'center'|'right',label:string){
 if(lines.length*lh>h+0.01)throw Error(`${label} does not fit its box. Enlarge the box or reduce the font size.`);
 ctx.textAlign=align;const ax=align==='left'?x:align==='center'?x+w/2:x+w;lines.forEach((l,i)=>ctx.fillText(l,ax,y+i*lh));ctx.textAlign='left';
}
async function drawContain(ctx:CanvasRenderingContext2D,src:string,e:DesignElement){const img=await loadImage(src);const r=Math.min(e.w/img.width,e.h/img.height);const w=img.width*r,h=img.height*r;ctx.drawImage(img,e.x+(e.w-w)/2,e.y+(e.h-h)/2,w,h);}
/** Draw a designed sticker/addendum at 300 DPI. Every overflow is an error, never silent clipping. */
export async function renderDesign(t:Template,item:PrintItem,test=false,bleed=0):Promise<HTMLCanvasElement>{
 t=currentName(t);
 const errs=validateDesign(t);if(errs.length)throw Error(errs.join(' '));await document.fonts.ready;
 const scale=300/25.4,b=bleed;const canvas=document.createElement('canvas');canvas.width=Math.round((t.width+2*b)*scale);canvas.height=Math.round((t.height+2*b)*scale);const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
 ctx.scale(scale,scale);ctx.translate(b,b);ctx.fillStyle=paper;ctx.fillRect(-b,-b,t.width+2*b,t.height+2*b);ctx.textBaseline='top';
 const accent=printAccent(t.accent);const els=t.elements??[];let qrEl:DesignElement|undefined;const builtin=t.builtIn==='vehicle-qr-v1';const showcase=builtin&&t.stickerStyle==='hiline-showcase'&&t.height>=45;
 if(builtin){ctx.strokeStyle=accent;ctx.lineWidth=Math.min(1.5,t.height/40);ctx.beginPath();ctx.roundRect(1,1,t.width-2,t.height-2,Math.min(5,t.height/8));ctx.stroke();}
 if(t.backgroundPhoto&&typeof item.photo_data==='string'){if(builtin){try{await drawContain(ctx,item.photo_data,{id:'background',type:'photo',x:3,y:t.height*(showcase?0.23:0.21),w:t.width-6,h:t.height*(showcase?0.42:0.49)});}catch{/* Honest white no-photo layout. */}}else{await drawContain(ctx,item.photo_data,{id:'background',type:'photo',x:2,y:27,w:t.width-4,h:t.height-54});ctx.fillStyle=paper;ctx.globalAlpha=0.75;for(const e of els)if(['title','dealer','text','field'].includes(e.type))ctx.fillRect(e.x-0.5,e.y-0.5,e.w+1,e.h+1);ctx.globalAlpha=1;}}
 const lines=(item.addendum as LineItem[]|undefined)??[];const totals=addendumTotals(lines,item.msrp,item.price);
 for(const e of els){
  const pt=(e.fontSize??t.fontSize)*25.4/72;const lh=pt*1.2;ctx.font=`${e.bold?700:400} ${pt}px "${t.font}", Arial`;ctx.fillStyle=e.ink==='accent'?accent:e.ink==='paper'?paper:ink;const align=e.align??'left';
  if(!builtin&&t.dealerDisplayName&&e.type==='dealer'&&t.logo){try{await drawContain(ctx,t.logo,e);continue;}catch{/* Sticker-only dealer text fallback. */}}
  if(!builtin&&e.id==='footer'&&t.poweredLogo){try{const label='Powered by';ctx.font='400 1.5px Arial';const lw=ctx.measureText(label).width;const logoW=12;const left=e.x+(e.w-lw-2-logoW)/2;ctx.fillText(label,left,e.y+0.5);await drawContain(ctx,t.poweredLogo,{...e,x:left+lw+2,w:logoW});continue;}catch{/* Text footer fallback. */}}
  if(builtin&&['dealer','title','text'].includes(e.type)){
   if(e.type==='dealer'&&t.logo&&t.height>=45){try{await drawContain(ctx,t.logo,e);continue;}catch{/* Dealer name fallback. */}}
   if(e.id==='footer'&&t.poweredLogo&&t.height>=45){try{if(!showcase){const h=Math.max(2,t.height*0.032);ctx.font='400 1.8px Arial';ctx.textAlign='center';ctx.fillText('Powered by DealerIQ',t.width/2,e.y);ctx.textAlign='left';await drawContain(ctx,t.poweredLogo,{...e,x:t.width/2+19,w:10,h});continue;}const h=Math.max(2,t.height*0.055);const label='Powered by';ctx.font=`400 ${h*0.6}px Arial`;const lw=ctx.measureText(label).width;const logoW=Math.min(t.width*0.38,h*5);const left=(t.width-lw-2-logoW)/2;ctx.fillText(label,left,e.y+(e.h-h*0.6)/2);await drawContain(ctx,t.poweredLogo,{...e,x:left+lw+2,y:e.y+(e.h-h)/2,w:logoW,h});continue;}catch{/* Text footer fallback. */}}
   const text=e.type==='dealer'?(t.dealerDisplayName||String(item.dealer_name??'')):e.type==='title'?(item.title||'Vehicle'):(e.text??'');
   const measure=(s:string,p:number)=>{ctx.font=`${e.bold?700:400} ${p*25.4/72}px "${t.font}", Arial`;return ctx.measureText(s).width;};
   const r=fitText(measure,[text],e.fontSize??t.fontSize,e.w,e.h);
   if(!r.ok)throw Error(`${e.type} does not fit this sticker size. Choose larger stock.`);
   const p=r.pt*25.4/72;ctx.font=`${e.bold?700:400} ${p}px "${t.font}", Arial`;fit(ctx,r.lines,e.x,e.y+(e.h-r.lines.length*p*1.2)/2,e.w,e.h,p*1.2,align,e.type);continue;
  }
  switch(e.type){
   case 'bar':{ctx.fillStyle=accent;if((builtin&&e.id==='vehicle-cta-band')||e.id==='hiline-cta-band'){ctx.beginPath();ctx.roundRect(e.x,e.y,e.w,e.h,e.h/2);ctx.fill();break;}const ex=(v:number,edge:number)=>Math.abs(v-edge)<0.01;const x0=ex(e.x,0)?-b:e.x,y0=ex(e.y,0)?-b:e.y,x1=ex(e.x+e.w,t.width)?t.width+b:e.x+e.w,y1=ex(e.y+e.h,t.height)?t.height+b:e.y+e.h;ctx.fillRect(x0,y0,x1-x0,y1-y0);break;}
   case 'qr':qrEl=e;break;
   case 'logo':if(t.logo)await drawContain(ctx,t.logo,e);break;
   case 'photo':{if(typeof item.photo_data==='string')await drawContain(ctx,item.photo_data,e);else if(test){ctx.strokeStyle=ink;ctx.lineWidth=0.2;ctx.setLineDash([1,1]);ctx.strokeRect(e.x,e.y,e.w,e.h);ctx.setLineDash([]);ctx.font='400 2.5px Arial';fit(ctx,['Vehicle photo (none approved)'],e.x+1,e.y+1,e.w-2,e.h-2,3,'left','Photo');}break;}
   case 'title':fit(ctx,wrap(ctx,item.title||'Vehicle',e.w),e.x,e.y,e.w,e.h,lh,align,'Vehicle title');break;
   case 'dealer':fit(ctx,wrap(ctx,t.dealerDisplayName||String(item.dealer_name??''),e.w),e.x,e.y,e.w,e.h,lh,align,'Dealer name');break;
   case 'text':case 'disclosure':fit(ctx,wrap(ctx,e.text??'',e.w),e.x,e.y,e.w,e.h,lh,align,e.type==='text'?'Custom text':'Disclosure');break;
   case 'field':{const f=e.field??'';const v=fieldText(item,f);if(!v)break;const label=DESIGN_FIELDS[f]??f;const weight=e.bold?700:400;const startPt=e.fontSize??t.fontSize;
    const measure=(s:string,p:number)=>{ctx.font=`${weight} ${p*25.4/72}px "${t.font}", Arial`;return ctx.measureText(s).width;};
    const r=fitText(measure,[`${label}: ${v}`,v],startPt,e.w,e.h);
    if(!r.ok)throw Error(`${label} (${v}) cannot fit its box even at ${MIN_FIT_PT} pt. A manager should widen or heighten this box under Template settings; the value is never shortened.`);
    const p=r.pt*25.4/72;ctx.font=`${weight} ${p}px "${t.font}", Arial`;fit(ctx,r.lines,e.x,e.y,e.w,e.h,p*1.2,align,label);break;}
   case 'lineItems':{const manu=e.field==='manufacturer';const list=manu?totals.manufacturer:totals.dealer;
    const head=manu?'Manufacturer-installed equipment (not added to totals)':'Dealer-added accessories & fees';let y=e.y;ctx.font=`700 ${pt}px "${t.font}", Arial`;fit(ctx,[head],e.x,y,e.w,lh,lh,'left',head);y+=lh;ctx.fillRect(e.x,y,e.w,0.25);y+=0.8;ctx.font=`400 ${pt}px "${t.font}", Arial`;
    if(!list.length){fit(ctx,['None listed'],e.x,y,e.w,e.y+e.h-y,lh,'left',head);break;}
    for(const li of list){const price=li.price===null?'Price not provided':usd(li.price);const pw=ctx.measureText(price).width+3;const label=manu?li.description:`${li.description} · ${CATEGORY_LABELS[li.category].replace('Dealer-installed ','Dealer ').replace('Dealer fee / service','Dealer fee')}`;const ls=wrap(ctx,label,e.w-pw);if(y+ls.length*lh>e.y+e.h+0.01)throw Error(`${head}: ${list.length} items do not fit. Enlarge the box or reduce the font size.`);ls.forEach((l,i)=>ctx.fillText(l,e.x,y+i*lh));ctx.textAlign='right';ctx.fillText(price,e.x+e.w,y);ctx.textAlign='left';y+=ls.length*lh;}
    break;}
   case 'totals':{const rows:[string,string,boolean][]=[['MSRP (as supplied)',usd(totals.msrp),false],[`Dealer-added items${totals.missingDealerPrices?` (${totals.missingDealerPrices} unpriced)`:''}`,totals.dealer.length?usd(totals.dealerTotal):usd(0),false],['MSRP + dealer additions',usd(totals.msrpPlusDealer),true],['Dealer selling price',usd(totals.sellingPrice),true]];
    if(rows.length*lh>e.h+0.01)throw Error('Price totals do not fit their box.');rows.forEach(([k,v,bold],i)=>{ctx.font=`${bold?700:400} ${pt}px "${t.font}", Arial`;ctx.fillText(k,e.x,e.y+i*lh);ctx.textAlign='right';ctx.fillText(v,e.x+e.w,e.y+i*lh);ctx.textAlign='left';});break;}
  }
 }
 if(test){ctx.save();ctx.translate(t.width/2,t.height/2);ctx.rotate(-Math.atan2(t.height,t.width));ctx.globalAlpha=0.18;ctx.fillStyle=ink;const fs=Math.max(3,Math.min(t.width,t.height)/8);ctx.font=`700 ${fs}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('TEST · NOT FOR PRODUCTION',0,0);ctx.restore();}
 if(qrEl){const qr=await loadImage(await QRCode.toDataURL(item.destination,{width:1500,margin:4,errorCorrectionLevel:'M',color:{dark:ink,light:paper}}));ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,qrEl.x,qrEl.y,qrEl.w,qrEl.w);ctx.imageSmoothingEnabled=true;if(builtin&&t.height>=45){ctx.strokeStyle=accent;ctx.lineWidth=0.9;const d=1.2,len=5;for(const [x,y,sx,sy] of [[qrEl.x-d,qrEl.y-d,1,1],[qrEl.x+qrEl.w+d,qrEl.y-d,-1,1],[qrEl.x-d,qrEl.y+qrEl.w+d,1,-1],[qrEl.x+qrEl.w+d,qrEl.y+qrEl.w+d,-1,-1]]){if(x===undefined||y===undefined||sx===undefined||sy===undefined)continue;ctx.beginPath();ctx.moveTo(x+sx*len,y);ctx.lineTo(x,y);ctx.lineTo(x,y+sy*len);ctx.stroke();}}}
 return canvas;
}
/** Physical placement for a label slot after printer calibration (mm, top-left origin). */
export function placement(entry:{x:number;y:number},t:Template,l:Layout,bleed:number){const s=l.scale??1;return {x:(entry.x-bleed)*s+(l.offsetX??0),y:(entry.y-bleed)*s+(l.offsetY??0),w:(t.width+2*bleed)*s,h:(t.height+2*bleed)*s};}
export async function createPdf(snapshot:Snapshot,test=false):Promise<Uint8Array>{
 const pages=paginate(snapshot.items,snapshot.template,snapshot.layout);const doc=await PDFDocument.create();const bleed=effectiveBleed(snapshot.template,snapshot.layout);
 for(const entries of pages){const page=doc.addPage([215.9*mm,279.4*mm]);for(const entry of entries){const canvas=await renderAny(snapshot.template,entry.item,test,bleed);const image=await doc.embedPng(canvas.toDataURL('image/png'));const p=placement(entry,snapshot.template,snapshot.layout,bleed);page.drawImage(image,{x:p.x*mm,y:(279.4-p.y-p.h)*mm,width:p.w*mm,height:p.h*mm});}}
 doc.setTitle(`${test?'TEST ':''}${snapshot.template_name} v${snapshot.template_version}`);doc.setSubject('Print at 100% / Actual size. Do not use Fit to page.');return doc.save();
}
/** Vector calibration sheet: label outlines (with offsets/scale) plus unscaled 100 mm rulers. */
export async function createCalibrationPdf(t:Template,l:Layout):Promise<Uint8Array>{
 const doc=await PDFDocument.create();const page=doc.addPage([215.9*mm,279.4*mm]);const font=await doc.embedFont(StandardFonts.Helvetica);const black=rgb(0,0,0);
 const slots=paginate(Array.from({length:l.rows*l.columns},(_,i)=>i),t,{...l,start:1})[0]??[];
 for(const s of slots){const p=placement(s,t,l,0);page.drawRectangle({x:p.x*mm,y:(279.4-p.y-p.h)*mm,width:p.w*mm,height:p.h*mm,borderColor:black,borderWidth:0.5});const cx=p.x+p.w/2,cy=279.4-p.y-p.h/2;page.drawLine({start:{x:(cx-3)*mm,y:cy*mm},end:{x:(cx+3)*mm,y:cy*mm},thickness:0.4,color:black});page.drawLine({start:{x:cx*mm,y:(cy-3)*mm},end:{x:cx*mm,y:(cy+3)*mm},thickness:0.4,color:black});page.drawText(String(s.slot+1),{x:(p.x+1)*mm,y:(279.4-p.y-4)*mm,size:7,font});}
 const ox=57.95,oy=150;page.drawLine({start:{x:ox*mm,y:oy*mm},end:{x:(ox+100)*mm,y:oy*mm},thickness:0.6,color:black});for(let i=0;i<=100;i+=5)page.drawLine({start:{x:(ox+i)*mm,y:oy*mm},end:{x:(ox+i)*mm,y:(oy+(i%10?2:4))*mm},thickness:0.3,color:black});
 page.drawLine({start:{x:ox*mm,y:oy*mm},end:{x:ox*mm,y:(oy-100)*mm},thickness:0.6,color:black});for(let i=0;i<=100;i+=5)page.drawLine({start:{x:ox*mm,y:(oy-i)*mm},end:{x:(ox+(i%10?2:4))*mm,y:(oy-i)*mm},thickness:0.3,color:black});
 const notes=['DealerIQ calibration sheet - print on PLAIN paper at 100% / Actual size (turn OFF Fit to page).','1) Rulers must measure exactly 100 mm. If a ruler measures L mm, set Scale = 100 / L.','2) Hold over your label sheet: outlines should match label edges. Shift with X/Y offset.',`Template ${t.width} x ${t.height} mm - ${l.rows} x ${l.columns} - offset ${l.offsetX??0}/${l.offsetY??0} mm - scale ${((l.scale??1)*100).toFixed(1)}%`];
 notes.forEach((n,i)=>page.drawText(n,{x:ox*mm,y:(oy+12+(notes.length-i)*4.5)*mm,size:7.5,font,color:black,maxWidth:150*mm}));
 doc.setTitle('DealerIQ printer calibration');return doc.save();
}
/** PNG preview of one sheet at 150 DPI (TEST content only). */
export async function pagePng(snapshot:Snapshot,pageIndex=0):Promise<Blob>{
 const pages=paginate(snapshot.items,snapshot.template,snapshot.layout);const entries=pages[pageIndex]??[];const dpi=150/25.4;const c=document.createElement('canvas');c.width=Math.round(215.9*dpi);c.height=Math.round(279.4*dpi);const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');ctx.fillStyle=paper;ctx.fillRect(0,0,c.width,c.height);const bleed=effectiveBleed(snapshot.template,snapshot.layout);
 for(const entry of entries){const img=await renderAny(snapshot.template,entry.item,true,bleed);const p=placement(entry,snapshot.template,snapshot.layout,bleed);ctx.drawImage(img,p.x*dpi,p.y*dpi,p.w*dpi,p.h*dpi);}
 return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('PNG failed')),'image/png'));
}
export function downloadBlob(name:string,body:Blob){const url=URL.createObjectURL(body);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
