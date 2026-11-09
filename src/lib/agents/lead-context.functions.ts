import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import {canUseExecutive} from './access';
export const assistantLeadContext=createServerFn({method:'POST'})
 .middleware([requireSupabaseAuth])
 .inputValidator((i:unknown)=>z.object({dealershipId:z.string().uuid(),customerId:z.string().uuid()}).parse(i))
 .handler(async({data,context})=>{
  const sb=context.supabase;
  if(!await canUseExecutive(sb,context.userId,data.dealershipId))throw new Error('Not authorized.');
  const lead=await sb.from('customers').select('id,first_name,last_name,status,source,contact_consent_at').eq('dealership_id',data.dealershipId).eq('id',data.customerId).maybeSingle();
  if(lead.error||!lead.data)throw new Error('Lead unavailable or not authorized.');
  const conversations=await sb.from('conversations').select('id,handler,channel,status,handoff_status,handoff_reason').eq('dealership_id',data.dealershipId).eq('customer_id',data.customerId).order('last_message_at',{ascending:false}).limit(5);
  if(conversations.error)throw new Error('Conversation context unavailable.');
  return {lead:lead.data,conversations:conversations.data};
 });
