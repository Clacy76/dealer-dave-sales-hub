import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {qrChatContext} from './qr.functions';
import {HILINE_EMBED_SIGN,HILINE_EMBED_DEALER,websiteVin} from './website-embed';
/** Public facts only; fixed authorized sign, no caller-selected tenant, no identity/capture writes. */
export const hilineWebsiteContext=createServerFn({method:'GET'}).handler(async()=>{
 const context=await qrChatContext({data:{token:HILINE_EMBED_SIGN}});if(!context)return null;
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:sign,error}=await supabaseAdmin.from('signage_signs').select('id').eq('token',HILINE_EMBED_SIGN).eq('dealership_id',HILINE_EMBED_DEALER).eq('active',true).is('assigned_to',null).maybeSingle();
 return error||!sign?null:context;
});
export const hilineWebsiteVehicle=createServerFn({method:'GET'})
 .inputValidator(input=>z.object({vin:z.string().max(17)}).parse(input))
 .handler(async({data})=>{
  const vin=websiteVin(data.vin);if(!vin)return null;
  const context=await hilineWebsiteContext();if(!context||context.test)return null;
  // Same public inventory projection as the authorized showroom path; never return private fields.
  const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
  const cutoff=new Date(Date.now()-context.maxAgeHours*3600000).toISOString();
  const {data:rows,error}=await supabaseAdmin.from('vehicles').select('id,public_token,vin,year,make,model,trim_level')
   .eq('dealership_id',HILINE_EMBED_DEALER).eq('vin',vin).eq('status','available').eq('public_visible',true).is('missing_since',null).gt('last_seen_at',cutoff).limit(2);
  if(error||rows?.length!==1)return null;
  const v=rows[0];if(!v)return null;
  return {id:v.id,token:v.public_token,vin:v.vin,title:[v.year,v.make,v.model,v.trim_level].filter(Boolean).join(' ')};
 });