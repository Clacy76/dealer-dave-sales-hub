export type Template = { kind: 'label'|'sticker'|'sheet'|'sign'; width:number; height:number; qrSize:number; qrX:number; qrY:number; textX:number; textY:number; textWidth:number; font:string; fontSize:number; accent:string; cta:string; fields:string[]; logo?:string; photo?:string };
export type Layout = { rows:number; columns:number; marginX:number; marginY:number; gapX:number; gapY:number; start:number };
export type PrintItem = { id:string; title:string; destination:string; price?:number|null; stock_number?:string|null; vin?:string|null; mileage?:number|null; exterior_color?:string|null; updated_at?:string; [key:string]:unknown };
export type Snapshot = { template:Template; template_name:string; template_version:number; items:PrintItem[]; layout:Layout };
export type Connection = { allowed_origin:string; path_pattern:string; external_dealer_id:string };
export const defaultLayout:Layout={rows:3,columns:2,marginX:12.7,marginY:12.7,gapX:3,gapY:3,start:1};
export function preset(kind:Template['kind']):Template {
 const dims=kind==='label'?[90,65,28]:kind==='sticker'?[190,120,45]:[190,250,50];
 const [width=90,height=65,qrSize=28]=dims;
 return {kind,width,height,qrSize,qrX:width-qrSize-5,qrY:5,textX:5,textY:5,textWidth:width-qrSize-15,font:'Barlow',fontSize:kind==='label'?12:20,accent:'orange',cta:'Escanea · Habla con Dave',fields:['stock_number','mileage'],};
}
export function safeOrigin(origin:string):boolean {
 try {const u=new URL(origin); return u.protocol==='https:' && u.origin===origin && !u.username && !u.password && !u.port && /^[a-z0-9.-]+$/i.test(u.hostname) && !/(localhost|\.local$|\.invalid$|\.test$|^[0-9.]+$)/i.test(u.hostname);}catch{return false;}
}
export function mappedTarget(c:Connection,id:string,url:string):boolean {
 if(!safeOrigin(c.allowed_origin)||!/^[a-zA-Z0-9_-]{1,120}$/.test(id)||!/^[a-zA-Z0-9_-]{1,120}$/.test(c.external_dealer_id))return false;
 if(!c.path_pattern.startsWith('/')||!c.path_pattern.includes('{dealer_id}')||!c.path_pattern.includes('{vehicle_id}'))return false;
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
export const fieldText=(item:PrintItem,field:string)=>{const value=item[field]; if(value===null||value===undefined||value==='')return '';if(field==='price')return Number(value).toLocaleString('en-US',{style:'currency',currency:'USD'}); if(field==='mileage')return `${Number(value).toLocaleString()} mi`;return String(value);};
