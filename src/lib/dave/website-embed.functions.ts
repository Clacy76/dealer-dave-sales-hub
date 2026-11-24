import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {qrChatContext} from './qr.functions';
import {websiteEmbed,websiteVin} from './website-embed';
const slug=z.string().regex(/^[a-z0-9-]{2,40}$/);
/** Public facts only for a reviewed embed: the sign must be active, unassigned and belong to that embed's own dealership. */
async function embedContext(s:string){
 const embed=websiteEmbed(s);if(!embed)return null;
 const context=await qrChatContext({data:{token:embed.sign}});if(!context)return null;
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:sign,error}=await supabaseAdmin.from('signage_signs').select('id').eq('token',embed.sign).eq('dealership_id',embed.dealer).eq('active',true).is('assigned_to',null).maybeSingle();
 return error||!sign?null:{...context,dealer:embed.dealerName};
}
/** Same public inventory projection as the showroom path, scoped to the embed's own dealership; never private fields. */
async function embedVehicle(s:string,raw:string){
 const vin=websiteVin(raw);const embed=websiteEmbed(s);if(!vin||!embed)return null;
 const context=await embedContext(s);if(!context||context.test)return null;
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const cutoff=new Date(Date.now()-context.maxAgeHours*3600000).toISOString();
 const {data:rows,error}=await supabaseAdmin.from('vehicles').select('id,public_token,vin,year,make,model,trim_level')
  .eq('dealership_id',embed.dealer).eq('vin',vin).eq('status','available').eq('public_visible',true).is('missing_since',null).gt('last_seen_at',cutoff).limit(2);
 if(error||rows?.length!==1)return null;
 const v=rows[0];if(!v)return null;
 return {id:v.id,token:v.public_token,vin:v.vin,title:[v.year,v.make,v.model,v.trim_level].filter(Boolean).join(' ')};
}
export const websiteEmbedContext=createServerFn({method:'GET'}).inputValidator(d=>z.object({slug}).parse(d)).handler(({data})=>embedContext(data.slug));
export const websiteEmbedVehicle=createServerFn({method:'GET'}).inputValidator(d=>z.object({slug,vin:z.string().max(17)}).parse(d)).handler(({data})=>embedVehicle(data.slug,data.vin));
/** Legacy Hi Line names kept for existing callers. */
export const hilineWebsiteContext=createServerFn({method:'GET'}).handler(()=>embedContext('hiline'));
export const hilineWebsiteVehicle=createServerFn({method:'GET'}).inputValidator(d=>z.object({vin:z.string().max(17)}).parse(d)).handler(({data})=>embedVehicle('hiline',data.vin));
