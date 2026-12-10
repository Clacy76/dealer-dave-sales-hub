export type Template = { stickerStyle?:'hiline-showcase'|'clay-cooley-reference'|'clay-cooley-photo-behind'|'clay-cooley-photo-above'; builtIn?:'vehicle-qr-v1'; dealerDisplayName?:string; poweredLogo?:string; backgroundPhoto?:boolean; elements?:DesignElement[]; safeInset?:number; bleed?:number; kind: 'label'|'sticker'|'sheet'|'sign'|'addendum'; width:number; height:number; qrSize:number; qrX:number; qrY:number; textX:number; textY:number; textWidth:number; font:string; fontSize:number; accent:string; cta:string; fields:string[]; logo?:string; photo?:string };
export type Layout = { rows:number; columns:number; marginX:number; marginY:number; gapX:number; gapY:number; start:number; productId?:string; offsetX?:number; offsetY?:number; scale?:number };
export type PrintItem = { id:string; title:string; destination:string; msrp?:number|null|undefined; addendum?:unknown; photo_data?:string|undefined; photo_path?:string|null|undefined; photo_url?:string|undefined; dealer_name?:string|null|undefined; price?:number|null; stock_number?:string|null; vin?:string|null; mileage?:number|null; exterior_color?:string|null; updated_at?:string; [key:string]:unknown };
export type Snapshot = { template:Template; template_name:string; template_version:number; items:PrintItem[]; layout:Layout };
/** Dealers whose stickers use DealerIQ's permanent /v/{token} QR (mirrors print_native_dealer in the database). */
export const NATIVE_PRINT_DEALERS:readonly string[]=['18e41ad9-fe06-407b-9533-d02c7c1830b9','9a8a1f4c-9214-4462-a0f4-74ce194f03f6'];
export type Connection = { allowed_origin:string; path_pattern:string; external_dealer_id:string };
export const defaultLayout:Layout={rows:3,columns:2,marginX:12.7,marginY:12.7,gapX:3,gapY:3,start:1};
export function preset(kind:Template['kind']):Template {
 const dims=kind==='label'?[90,65,28]:kind==='sticker'?[190,120,45]:[190,250,50];
 const [width=90,height=65,qrSize=28]=dims;
 return {kind,width,height,qrSize,qrX:width-qrSize-5,qrY:5,textX:5,textY:5,textWidth:width-qrSize-15,font:'Barlow',fontSize:kind==='label'?12:20,accent:'orange',cta:'Escanea · Habla con D.A.I.V.E.',fields:['stock_number','mileage'],};
}
export function safeOrigin(origin:string):boolean {
 try {const u=new URL(origin); return u.protocol==='https:' && u.origin===origin && !u.username && !u.password && !u.port && /^[a-z0-9.-]+$/i.test(u.hostname) && !/(localhost|\.local$|\.invalid$|\.test$|^[0-9.]+$)/i.test(u.hostname);}catch{return false;}
}
export function mappedTarget(c:Connection,id:string,url:string):boolean {
 if(!safeOrigin(c.allowed_origin)||!/^[a-zA-Z0-9_-]{1,120}$/.test(id)||!/^[a-zA-Z0-9_-]{1,120}$/.test(c.external_dealer_id))return false;
 const native=c.allowed_origin==='https://newlook.dealeriq.co'&&NATIVE_PRINT_DEALERS.includes(c.external_dealer_id)&&c.path_pattern==='/v/{vehicle_id}'&&/^[a-z0-9]{8,32}$/.test(id);
 if(!native&&(!c.path_pattern.startsWith('/')||!c.path_pattern.includes('{dealer_id}')||!c.path_pattern.includes('{vehicle_id}')))return false;
 if(/[\s\\?#@]/.test(url)||/%(2f|5c|2e|00)/i.test(url)||/(^|\/)\.\.?($|\/)/.test(url))return false;
 const expected=c.allowed_origin+c.path_pattern.replaceAll('{dealer_id}',c.external_dealer_id).replaceAll('{vehicle_id}',id);
 try {const u=new URL(url);return u.protocol==='https:'&&u.origin===c.allowed_origin&&url===expected&&u.href===url;}catch{return false;}
}
export function productionReady(c:Connection|null,d:{dealership_id:string; external_dealer_id:string;external_vehicle_id:string;destination_url:string;status:string;verified_at:string|null}|undefined,dealer:string):boolean {
 return Boolean(c&&d&&d.dealership_id===dealer&&d.external_dealer_id===c.external_dealer_id&&d.status==='verified'&&d.verified_at&&mappedTarget(c,d.external_vehicle_id,d.destination_url));
}
export function validateTemplate(t:Template):string[] {
 const errors:string[]=[];
 if(![t.width,t.height,t.qrSize,t.qrX,t.qrY,t.textX,t.textY,t.textWidth,t.fontSize].every(Number.isFinite))errors.push('All dimensions must be finite.');
 if(t.width<25||t.width>215.9||t.height<25||t.height>279.4)errors.push('Sticker must fit Letter paper.');
 if(!['Barlow','Archivo','Arial'].includes(t.font)||t.fontSize<8||t.fontSize>36)errors.push('Use an approved font at 8–36 pt.');
 for(const asset of [t.logo,t.photo])if(asset&&!/^data:image\/(png|jpeg);base64,/.test(asset))errors.push('Only uploaded approved PNG/JPEG assets are allowed.');
 if(t.qrSize<20||t.qrX<0||t.qrY<0||t.qrX+t.qrSize>t.width||t.qrY+t.qrSize>t.height)errors.push('QR must be at least 20 mm and entirely inside the sticker.');
 if(t.textX<0||t.textY<0||t.textWidth<10||t.textX+t.textWidth>t.width||t.textY>t.height-10)errors.push('Text must stay inside the sticker.');
 if(t.textX<t.qrX+t.qrSize&&t.textX+t.textWidth>t.qrX&&t.textY<t.qrY+t.qrSize&&t.textY+30>t.qrY)errors.push('Text and QR areas must not overlap.');
 return errors;
}
export function paginate<T>(items:T[],t:Template,l:Layout):{item:T;x:number;y:number;slot:number}[][] {
 if(![l.rows,l.columns,l.start].every(Number.isInteger)||l.rows<1||l.columns<1||l.start<1||l.start>l.rows*l.columns||![l.marginX,l.marginY,l.gapX,l.gapY].every(n=>Number.isFinite(n)&&n>=0))throw Error('Invalid label layout or start position.');
 if(l.marginX*2+l.columns*t.width+(l.columns-1)*l.gapX>215.9+0.001||l.marginY*2+l.rows*t.height+(l.rows-1)*l.gapY>279.4+0.001)throw Error('Labels do not fit Letter paper at actual size.');
 const pages:{item:T;x:number;y:number;slot:number}[][]=[];
 items.forEach((item,i)=>{const n=i+l.start-1;const page=Math.floor(n/(l.rows*l.columns));const slot=n%(l.rows*l.columns); const entries=pages[page]??[];entries.push({item,slot,x:l.marginX+(slot%l.columns)*(t.width+l.gapX),y:l.marginY+Math.floor(slot/l.columns)*(t.height+l.gapY)});pages[page]=entries;});
 return pages;
}
export const stale=(date:string|null|undefined)=>!date||Date.now()-new Date(date).getTime()>24*3600*1000;
export const fieldText=(item:PrintItem,field:string)=>{const value=item[field]; if(value===null||value===undefined||value==='')return '';if(field==='price'||field==='msrp')return Number(value).toLocaleString('en-US',{style:'currency',currency:'USD'}); if(field==='mileage')return `${Number(value).toLocaleString()} mi`;return String(value);};

// ---------- Drag-and-drop design model (sticker + window addendum studio) ----------
export type ElementType='bar'|'title'|'field'|'text'|'dealer'|'qr'|'logo'|'photo'|'lineItems'|'totals'|'disclosure';
export type DesignElement={id:string;type:ElementType;x:number;y:number;w:number;h:number;fontSize?:number;bold?:boolean;align?:'left'|'center'|'right';field?:string;text?:string;ink?:'accent'|'paper'};
export const DESIGN_FIELDS:Record<string,string>={price:'Selling price',msrp:'MSRP',stock_number:'Stock #',vin:'VIN',mileage:'Mileage',exterior_color:'Exterior',interior_color:'Interior',engine:'Engine',transmission:'Transmission',drivetrain:'Drivetrain',fuel_type:'Fuel'};
export const ELEMENT_LABELS:Record<ElementType,string>={bar:'Color bar',title:'Vehicle title',field:'Vehicle field',text:'Custom text',dealer:'Dealer name',qr:'QR code',logo:'Dealer logo',photo:'Vehicle photo',lineItems:'Line items',totals:'Price totals',disclosure:'Disclosure'};
export const DEFAULT_DISCLOSURE='Dealer-installed accessories and fees are not manufacturer equipment and are listed separately. Manufacturer equipment is shown for information and is not added to the totals. Prices are as supplied by the dealership at print time and exclude tax, title, license and registration unless stated. See dealer for details.';
const r1=(n:number)=>Math.round(n*10)/10;
let seq=0;const el=(type:ElementType,x:number,y:number,w:number,h:number,extra:Partial<DesignElement>={}):DesignElement=>({id:`${type}-${++seq}`,type,x:r1(x),y:r1(y),w:Math.floor(w*10)/10,h:Math.floor(h*10)/10,...extra});

/** Starting designs sized to the chosen sheet/label. All values in mm. */
export function designPreset(use:'qr-label'|'sticker'|'addendum',width:number,height:number):Template{
 const W=width,H=height;
 if(use==='addendum'){
  const m=8,q=38;const elements=[el('bar',0,0,W,4),el('logo',m,8,50,16),el('dealer',m+54,9,W-2*m-54,8,{fontSize:14,bold:true,align:'right'}),el('title',m,28,W-2*m,12,{fontSize:20,bold:true}),el('field',m,41,(W-2*m)/2,6,{field:'vin',fontSize:9}),el('field',m+(W-2*m)/2,41,(W-2*m)/2,6,{field:'stock_number',fontSize:9,align:'right'}),el('photo',m,49,W-2*m-q-6,55),el('qr',W-m-q,49,q,q),el('text',W-m-q,49+q+1,q,14,{text:'Scan · Talk with D.A.I.V.E.',fontSize:8,bold:true,align:'center'}),el('lineItems',m,110,W-2*m,56,{field:'manufacturer',fontSize:9}),el('lineItems',m,170,W-2*m,46,{field:'dealer',fontSize:9}),el('totals',m+(W-2*m)/2,220,(W-2*m)/2,28,{fontSize:10}),el('disclosure',m,H-27,W-2*m,19,{fontSize:6.5,text:DEFAULT_DISCLOSURE})];
  return {kind:'addendum',width:W,height:H,qrSize:q,qrX:W-m-q,qrY:49,textX:m,textY:28,textWidth:W-2*m-q-6,font:'Archivo',fontSize:10,accent:'orange',cta:'Scan · Talk with D.A.I.V.E.',fields:[],elements,safeInset:6.4,bleed:0};
 }
 if(use==='qr-label'){
  const q=Math.max(20,Math.min(H-3,W*0.45,40));const tx=q+3;const tw=W-tx-1.5;
  const fs=H<30?7:9;const elements=[el('qr',1.5,(H-q)/2,q,q),el('title',tx,1.5,tw,H*0.42,{fontSize:fs,bold:true}),el('field',tx,1.5+H*0.44,tw,H*0.22,{field:'stock_number',fontSize:fs-1}),el('text',tx,H-1.5-H*0.26,tw,H*0.26,{text:'Scan · D.A.I.V.E.',fontSize:fs-1,bold:true})];
  return {kind:'label',width:W,height:H,qrSize:r1(q),qrX:1.5,qrY:r1((H-q)/2),textX:r1(tx),textY:1.5,textWidth:r1(tw),font:'Barlow',fontSize:8,accent:'orange',cta:'Scan · D.A.I.V.E.',fields:[],elements,safeInset:1.5,bleed:0};
 }
 const q=Math.max(20,Math.min(45,H*0.5,W*0.4));const m=4;const tw=W-q-3*m;
 const elements=[el('bar',0,0,W,3),el('logo',m,5,Math.min(40,tw),10),el('title',m,17,tw,H*0.25,{fontSize:12,bold:true}),el('field',m,18+H*0.25,tw,8,{field:'price',fontSize:14,bold:true}),el('field',m,27+H*0.25,tw,6,{field:'stock_number',fontSize:8}),el('qr',W-m-q,6,q,q),el('text',W-m-q,7+q,q,8,{text:'Scan · Talk with D.A.I.V.E.',fontSize:7,bold:true,align:'center'})];
 return {kind:'sticker',width:W,height:H,qrSize:r1(q),qrX:r1(W-m-q),qrY:6,textX:m,textY:17,textWidth:r1(tw),font:'Barlow',fontSize:10,accent:'orange',cta:'Scan · Talk with D.A.I.V.E.',fields:[],elements,safeInset:1.5,bleed:0};
}

const overlap=(a:DesignElement,b:DesignElement)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
/** Keep legacy guard fields (qrX/qrY/qrSize) mirrored from the QR element. */
export function syncQr(t:Template):Template{const q=t.elements?.find(e=>e.type==='qr');if(!q)return t;const size=r1(Math.min(q.w,q.h));return {...t,qrX:q.x,qrY:q.y,qrSize:size,elements:t.elements!.map(e=>e===q?{...e,w:size,h:size}:e)};}
export function validateDesign(t:Template):string[]{
 const els=t.elements??[];if(!els.length)return validateTemplate(t);
 const e:string[]=[];const inset=t.safeInset??1.5;
 if(t.width<25||t.width>215.9||t.height<25||t.height>279.4)e.push('Sticker must be 25 mm–Letter size.');
 if(!['Barlow','Archivo','Arial'].includes(t.font))e.push('Use an approved font.');
 if(!Number.isFinite(inset)||inset<0||inset>15)e.push('Safe area must be 0–15 mm.');
 if((t.bleed??0)<0||(t.bleed??0)>3)e.push('Bleed must be 0–3 mm.');
 for(const asset of [t.logo,t.photo])if(asset&&!/^data:image\/(png|jpeg);base64,/.test(asset))e.push('Only uploaded approved PNG/JPEG assets are allowed.');
 const qrs=els.filter(x=>x.type==='qr');if(qrs.length!==1)e.push('Add exactly one QR code.');
 for(const x of els){const name=ELEMENT_LABELS[x.type];
  if(![x.x,x.y,x.w,x.h].every(Number.isFinite)||x.w<2||x.h<2){e.push(`${name}: size must be at least 2 mm.`);continue;}
  const edge=x.type==='bar'?0:inset;
  if(x.x<edge-0.01||x.y<edge-0.01||x.x+x.w>t.width-edge+0.01||x.y+x.h>t.height-edge+0.01)e.push(`${name} is outside the ${x.type==='bar'?'sticker':`${inset} mm safe area`}.`);
  if(x.fontSize!==undefined&&(x.fontSize<5||x.fontSize>48))e.push(`${name}: font size must be 5–48 pt.`);
  if(x.type==='field'&&!(x.field&&x.field in DESIGN_FIELDS))e.push('Vehicle field element needs a field.');
 }
 const q=qrs[0];if(q){if(Math.abs(q.w-q.h)>0.05)e.push('QR must be square.');if(Math.min(q.w,q.h)<20)e.push('QR must be at least 20 mm.');for(const x of els)if(x!==q&&x.type!=='bar'&&overlap(x,q))e.push(`${ELEMENT_LABELS[x.type]} overlaps the QR code (keep the quiet zone clear).`);if(els.some(x=>x.type==='bar'&&overlap(x,q)))e.push('Color bar overlaps the QR code.');}
 return [...new Set(e)];
}
export function validateLayout(l:Layout,t:Template):string[]{
 const e:string[]=[];const ox=l.offsetX??0,oy=l.offsetY??0,s=l.scale??1;
 if(!Number.isFinite(ox)||!Number.isFinite(oy)||Math.abs(ox)>6||Math.abs(oy)>6)e.push('Printer offsets must be within ±6 mm.');
 if(!Number.isFinite(s)||s<0.97||s>1.03)e.push('Scale correction must be 97%–103%.');
 const right=(l.marginX+l.columns*t.width+(l.columns-1)*l.gapX)*s+ox,bottom=(l.marginY+l.rows*t.height+(l.rows-1)*l.gapY)*s+oy;
 if(l.marginX*s+ox< -0.01||l.marginY*s+oy< -0.01||right>215.91||bottom>279.41)e.push('Offsets/scale push labels off the Letter page.');
 try{paginate([],t,l);}catch(err){e.push((err as Error).message);}
 return e;
}
/** Effective bleed: never more than half the gap or the margin, so neighbours are not printed on. */
export const effectiveBleed=(t:Template,l:Layout)=>Math.max(0,Math.min(t.bleed??0,l.columns>1?l.gapX/2:l.marginX,l.rows>1?l.gapY/2:l.marginY,l.marginX,l.marginY));
