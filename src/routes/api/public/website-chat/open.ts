import {createFileRoute} from '@tanstack/react-router';
import {WEBSITE_CHAT_OPENS_ENABLED} from '@/lib/release-gates';
import {corsHeaders,handleOpen,type OpenResult} from '@/lib/analytics/website-chat-opens';
/** Public launcher event. Exact reviewed site origin + dealer, per-visit idempotency and per-dealer rate limit are enforced server-side. */
export const Route=createFileRoute('/api/public/website-chat/open')({server:{handlers:{
  OPTIONS:({request})=>new Response(null,{status:204,headers:corsHeaders(request.headers.get('Origin'))}),
  POST:({request})=>handleOpen(request,{enabled:WEBSITE_CHAT_OPENS_ENABLED,record:async a=>{
    const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
    const rpc=supabaseAdmin.rpc as unknown as (fn:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>;
    const {data,error}=await rpc('record_website_chat_open',{_dealer:a.dealer,_sign_token:a.sign,_visit:a.visit,_with_vehicle:a.vehicle});
    if(error)throw new Error('record failed');return data as OpenResult;
  }}),
}}});
