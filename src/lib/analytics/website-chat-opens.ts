import {z} from 'zod';
import {embedForOrigin,embedForOriginDealer} from '@/lib/dave/website-embed';
/** Launcher "Website chat opens": counted before the email gate, separate from chat sessions. No personal data accepted. */
export const OPEN_BODY_MAX_BYTES=256;
const body=z.object({dealer:z.string().uuid(),visit:z.string().uuid(),vehicle:z.boolean()}).strict();
export type OpenResult='counted'|'duplicate'|'rejected'|'limited';
export type OpenDeps={enabled:boolean;record:(a:{dealer:string;sign:string;visit:string;vehicle:boolean})=>Promise<OpenResult>};
const join=(parts:Uint8Array[],size:number)=>{const out=new Uint8Array(size);let o=0;for(const p of parts){out.set(p,o);o+=p.byteLength;}return out;};
export function corsHeaders(origin:string|null):Record<string,string>{
  const h:Record<string,string>={'Cache-Control':'no-store','Vary':'Origin'};
  if(origin&&embedForOrigin(origin)){h['Access-Control-Allow-Origin']=origin;h['Access-Control-Allow-Methods']='POST, OPTIONS';h['Access-Control-Allow-Headers']='Content-Type';h['Access-Control-Max-Age']='600';}
  return h;
}
export async function handleOpen(request:Request,deps:OpenDeps):Promise<Response>{
  const origin=request.headers.get('Origin');const h=corsHeaders(origin);
  const json=(status:number,result:string)=>Response.json({result},{status,headers:h});
  if(!origin||!embedForOrigin(origin))return json(403,'rejected');
  if(!deps.enabled)return json(503,'not_active');
  const reader=request.body?.getReader();let size=0;const parts:Uint8Array[]=[];
  if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>OPEN_BODY_MAX_BYTES){await reader.cancel();return json(413,'rejected');}parts.push(value);}
  let parsed;try{parsed=body.safeParse(JSON.parse(new TextDecoder().decode(join(parts,size))));}catch{return json(400,'rejected');}
  const embed=parsed.success?embedForOriginDealer(origin,parsed.data.dealer):null;
  if(!parsed.success||!embed)return json(400,'rejected');
  try{
    const r=await deps.record({dealer:embed.dealer,sign:embed.sign,visit:parsed.data.visit,vehicle:parsed.data.vehicle});
    return json(r==='limited'?429:r==='rejected'?403:200,r);
  }catch{return json(500,'error');}
}
/** Rows are existing sign source events filtered to entry='website_open'; scans are never included. */
export type OpenEvent={has_vehicle:boolean|null};
export function summarizeOpens(rows:readonly OpenEvent[]){return {opens:rows.length,withVehicle:rows.filter(r=>r.has_vehicle===true).length};}
