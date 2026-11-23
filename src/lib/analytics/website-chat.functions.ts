import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import {assertCorporateAccess} from '@/lib/admin/access';
import {bySource,summarize,type ChatRow} from './website-chat';
import {WEBSITE_CHAT_OPENS_ENABLED} from '@/lib/release-gates';
import {summarizeOpens,type OpenDay} from './website-chat-opens';

const input=z.object({scope:z.enum(['platform','dealer']),dealershipId:z.string().uuid().nullable(),from:z.string().date(),to:z.string().date()});

/** Aggregate-only analytics. Authorization is verified as the caller before the privileged read, which is always scoped. */
export const websiteChatAnalytics=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(d=>input.parse(d)).handler(async({data,context})=>{
  const {supabase,userId,claims}=context;
  if(data.scope==='platform'){
    const {data:role,error}=await supabase.from('user_roles').select('role').eq('user_id',userId).eq('role','platform_admin').maybeSingle();
    if(error)throw new Error('Unable to verify platform authority');
    assertCorporateAccess({verifiedPlatformRole:role?.role==='platform_admin',aal:typeof claims['aal']==='string'?claims['aal']:null},import.meta.env.PROD);
  }else{
    if(!data.dealershipId)throw new Error('Dealership required');
    const {data:ok,error}=await supabase.rpc('is_dealer_manager',{_u:userId,_d:data.dealershipId});
    if(error||ok!==true)throw new Error('Owner or store admin access required');
  }
  const {supabaseAdmin:a}=await import('@/integrations/supabase/client.server');
  const end=new Date(`${data.to}T00:00:00Z`);end.setUTCDate(end.getUTCDate()+1);
  let q=a.from('dave_qr_chats').select('dealership_id,sign_id,created_at,turns,conversation_id,transcript,dealerships(name),signage_signs(name,campaign)').eq('test',false).gte('created_at',`${data.from}T00:00:00Z`).lt('created_at',end.toISOString()).order('created_at',{ascending:false}).limit(5000);
  if(data.dealershipId)q=q.eq('dealership_id',data.dealershipId);
  const {data:raw,error}=await q;if(error)throw new Error('Analytics read unavailable');
  type Raw={dealership_id:string;sign_id:string|null;created_at:string;turns:number|null;conversation_id:string|null;transcript:unknown;dealerships:{name:string}|null;signage_signs:{name:string|null;campaign:string|null}|null};
  const rows:ChatRow[]=((raw??[]) as unknown as Raw[]).map(r=>({dealership_id:r.dealership_id,dealership_name:r.dealerships?.name??'Dealership',sign_id:r.sign_id,sign_name:r.signage_signs?.name??null,campaign:r.signage_signs?.campaign??null,created_at:r.created_at,turns:r.turns,conversation_id:r.conversation_id,transcript:r.transcript}));
  let dealers:{id:string;name:string}[]=[];
  if(data.scope==='platform'){const d=await supabase.rpc('platform_dealership_directory');dealers=((d.data??[]) as {id:string;name:string}[]).map(x=>({id:x.id,name:x.name}));}
  // Opens are a separate launcher metric; before activation nothing exists and nothing is backfilled.
  let opens:{active:false}|{active:true;opens:number;withVehicle:number}={active:false};
  if(WEBSITE_CHAT_OPENS_ENABLED){
    const from=a.from as unknown as (t:string)=>{select:(c:string)=>{gte:(k:string,v:string)=>{lte:(k:string,v:string)=>{eq:(k:string,v:string)=>Promise<{data:OpenDay[]|null;error:unknown}>}&PromiseLike<{data:OpenDay[]|null;error:unknown}>}}};
    const base=from.call(a,'website_chat_open_daily').select('day,opens,opens_with_vehicle').gte('day',data.from).lte('day',data.to);
    const res=data.dealershipId?await base.eq('dealership_id',data.dealershipId):await base;
    if(res.error)throw new Error('Opens read unavailable');opens={active:true,...summarizeOpens(res.data??[])};
  }
  return {opens,total:summarize(rows),sources:bySource(rows),dealers,capped:rows.length>=5000};
});
