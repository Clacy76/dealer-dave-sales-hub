import {createServerFn} from '@tanstack/react-start';import {createClient} from '@supabase/supabase-js';import type {Database} from '@/integrations/supabase/types';
export const resolveGeneralQr=createServerFn({method:'GET'}).inputValidator((d:{token:string})=>({token:String(d.token??'')})).handler(async({data})=>{
 const none={target:null as string|null,title:'',dealer:''};if(!/^[a-f0-9]{32}$/.test(data.token))return none;
 const key=process.env['SUPABASE_PUBLISHABLE_KEY'];const url=process.env['SUPABASE_URL'];if(!key||!url)return none;
 const sb=createClient<Database>(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{const headers=new Headers(init?.headers);if(key.startsWith('sb_')&&headers.get('Authorization')===`Bearer ${key}`)headers.delete('Authorization');headers.set('apikey',key);return fetch(input,{...init,headers});}}});
 const {data:rows,error}=await sb.rpc('resolve_general_qr',{_token:data.token});const r=rows?.[0];if(error||!r)return none;
 return {target:r.target_url??null,title:r.sign_name,dealer:r.dealer_name};
});