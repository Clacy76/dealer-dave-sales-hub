import { validateVin } from '@/lib/consumer/vin';
import { specificationsFromVpic, type Specifications } from './specifications';
/** Shared bounded, read-only authoritative context refresh. No database, OEM provider or paid calls. */
export async function vinSpecifications(vin:string):Promise<Specifications|null> {
 const check=validateVin(vin);if(!check.ok)return null;
 try {
  const res=await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${check.vin}?format=json`,{signal:AbortSignal.timeout(8000),redirect:'manual',headers:{accept:'application/json'}});
  if(!res.ok)return null;const reader=res.body?.getReader();if(!reader)return null;
  const parts:Uint8Array[]=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>200000){await reader.cancel();return null;}parts.push(value);}
  const bytes=new Uint8Array(size);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length;}
  const json=JSON.parse(new TextDecoder().decode(bytes)) as {Results?:Record<string,unknown>[]};const row=json.Results?.[0];
  if(!row || typeof row['Make']!=='string' || typeof row['Model']!=='string')return null;
  return specificationsFromVpic(row,check.vin);
 }catch{return null;}
}
