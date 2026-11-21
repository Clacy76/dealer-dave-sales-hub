import {createServerFn} from '@tanstack/react-start';
import {setResponseHeader} from '@tanstack/react-start/server';
import {z} from 'zod';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import {completedSessionDetail,type ShopperSession} from './shopper-sessions';

const scope=z.object({dealershipId:z.string().uuid()});
/** Caller-scoped reads only: existing RLS also restricts website sessions to managers or assigned customers. */
export const shopperSessionList=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(d=>scope.parse(d)).handler(async({data,context})=>{
  setResponseHeader('Cache-Control','no-store');
  const sb=context.supabase;
  const membership=await sb.rpc('is_member',{_user_id:context.userId,_dealership_id:data.dealershipId});
  if(membership.error||membership.data!==true)throw new Error('Active dealership membership required');
  const [vehicle,website]=await Promise.all([
    sb.from('vehicle_chats').select('id,vehicle_title,created_at,expires_at,turns,conversation_id').eq('dealership_id',data.dealershipId).order('created_at',{ascending:false}).limit(200),
    sb.from('dave_qr_chats').select('id,created_at,expires_at,revoked_at,last_turn_at,turns,conversation_id,test').eq('dealership_id',data.dealershipId).order('created_at',{ascending:false}).limit(200),
  ]);
  if(vehicle.error||website.error)throw new Error('Saved shopper sessions unavailable');
  const now=Date.now();
  const sessions:ShopperSession[]=[
    ...(vehicle.data??[]).map(r=>({id:r.id,kind:'vehicle' as const,title:r.vehicle_title,createdAt:r.created_at,lastActiveAt:null,turns:r.turns,conversationId:r.conversation_id,test:false,expired:Date.parse(r.expires_at)<now,channel:'qr' as const})),
    ...(website.data??[]).map(r=>({id:r.id,kind:'website' as const,title:'Website / showroom shopper',createdAt:r.created_at,lastActiveAt:r.last_turn_at,turns:r.turns,conversationId:r.conversation_id,test:r.test,expired:!!r.revoked_at||Date.parse(r.expires_at)<now,channel:'unknown' as const})),
  ].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
  return {sessions,capped:vehicle.data?.length===200||website.data?.length===200};
});

export const shopperSessionTranscript=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(d=>scope.extend({kind:z.enum(['vehicle','website']),id:z.string().uuid()}).parse(d)).handler(async({data,context})=>{
  setResponseHeader('Cache-Control','no-store');
  const sb=context.supabase;
  const membership=await sb.rpc('is_member',{_user_id:context.userId,_dealership_id:data.dealershipId});
  if(membership.error||membership.data!==true)throw new Error('Active dealership membership required');
  const read=await sb.from(data.kind==='vehicle'?'vehicle_chats':'dave_qr_chats').select('transcript,turns,conversation_id').eq('dealership_id',data.dealershipId).eq('id',data.id).maybeSingle();
  if(read.error||!read.data)throw new Error('This session is not available in this dealership');
  const detail=completedSessionDetail(read.data.transcript);
  return {messages:detail.messages,channel:detail.channel,turns:detail.completedTurns,conversationId:read.data.conversation_id};
});