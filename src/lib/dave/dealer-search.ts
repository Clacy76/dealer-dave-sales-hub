export type DealerCriteria={text:string;condition:''|'new'|'used'|'cpo';maxPrice:number|null;maxMileage:number|null;sort:'price'|'aged'};
export const emptyCriteria:DealerCriteria={text:'',condition:'',maxPrice:null,maxMileage:null,sort:'price'};
/** Extract explicit search constraints only; never invent a customer's budget or trade value. */
export function criteriaFromMessage(message:string,previous:DealerCriteria=emptyCriteria):DealerCriteria{
 const p={...previous};const m=message.toLowerCase();
 const price=m.match(/(?:under|below|up to|budget(?: is| of)?)\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/);
 if(price?.[1]&&!/^\s*(miles|mi)\b/.test(m.slice((price.index??0)+price[0].length)))p.maxPrice=Math.round(Number(price[1].replace(/,/g,''))*(price[2]?1000:1));
 const miles=m.match(/(?:under|below|less than)\s*(\d[\d,]*)\s*(k)?\s*(?:miles|mi)/);
 if(miles?.[1])p.maxMileage=Number(miles[1].replace(/,/g,''))*(miles[2]?1000:1);
 if(/\bnew\b/.test(m))p.condition='new';else if(/\bused\b/.test(m))p.condition='used';else if(/\b(cpo|certified)\b/.test(m))p.condition='cpo';
 if(/\b(aged|long.days|oldest stock)\b/.test(m))p.sort='aged';
 const words=message.match(/\b(?:toyota|honda|ford|chevrolet|nissan|hyundai|kia|jeep|ram|gmc|subaru|mazda|volkswagen|bmw|mercedes|audi|lexus|tesla|suv|sedan|truck|awd|4wd|hybrid|electric|accord|civic|camry|corolla|rav4|cr-v|f-150)\b/gi);
 if(words?.length)p.text=[...new Set(words.map(w=>w.toLowerCase()))].join(' ');
 if(/\b(clear filters|start over|any vehicle)\b/.test(m))return {...emptyCriteria};
 return p;
}
export function customerAvailable(v:{status:string;public_visible:boolean;missing_since:string|null;last_seen_at:string|null},test:boolean,maxAgeHours:number,now=Date.now()){
 if(v.status!=='available'||!v.public_visible||v.missing_since)return false;
 return test||Boolean(v.last_seen_at&&new Date(v.last_seen_at).getTime()>now-maxAgeHours*3600000);
}
export function stockDays(received:string|null,now=Date.now()):number|null{return received?Math.max(0,Math.floor((now-new Date(received).getTime())/86400000)):null;}
export function serviceTradeAllowed(journey:string,enabled:boolean,consent:boolean){return journey==='service'&&enabled&&consent;}