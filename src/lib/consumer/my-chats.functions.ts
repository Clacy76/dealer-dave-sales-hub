import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { requireVerifiedShopper } from './qr-entry.server';
import { sessionTurns } from '@/lib/crm/shopper-sessions';
import { hasCompletedExchange } from './chat-completion';

export const myShopperChats=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  setResponseHeader('Cache-Control','no-store');
  const user=await requireVerifiedShopper(context.supabase);
  const rows=await context.supabase.from('vehicle_chats').select('id,vehicle_title,dealer_name,created_at,transcript').eq('consumer_user_id',user.id).order('created_at',{ascending:false}).limit(50);
  if(rows.error)throw new Error('Your saved conversations are unavailable. Please try again.');
  return (rows.data??[]).map(row=>({...row,transcript:sessionTurns(row.transcript).map(({role,body})=>({role,body}))}));
});

/** Fixed template and verified recipient; the browser supplies neither recipient nor URL nor transcript. */
export const emailMyShopperChat=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator(input=>z.object({chatId:z.string().uuid(),requestId:z.string().uuid()}).strict().parse(input))
  .handler(async({data,context})=>{
    setResponseHeader('Cache-Control','no-store');
    const user=await requireVerifiedShopper(context.supabase);
    const row=await context.supabase.from('vehicle_chats').select('id,transcript').eq('id',data.chatId).eq('consumer_user_id',user.id).maybeSingle();
    if(row.error||!row.data)throw new Error('This conversation is not in your account');
    if(!hasCompletedExchange(sessionTurns(row.data.transcript)))throw new Error('Finish an exchange before emailing your conversation');
    const {sendTemplateEmail}=await import('@/lib/email-templates/send-email');
    return sendTemplateEmail('shopper-chat-link',user.email,{templateData:{url:`https://newlook.dealeriq.co/my-chats?chatId=${row.data.id}`},idempotencyKey:`shopper-chat-link:${user.id}:${row.data.id}:${data.requestId}`});
  });