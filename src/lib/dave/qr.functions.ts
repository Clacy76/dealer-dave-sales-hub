import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import {requireSignShopper,requireSignAccess,bindingRpc} from '@/lib/consumer/qr-entry.server';
import {createServerFn} from '@tanstack/react-start';import {createClient} from '@supabase/supabase-js';import {z} from 'zod';import type {Database,Json} from '@/integrations/supabase/types';
import {CUSTOMER_QR_SUBMISSION_ENABLED,requireReleaseGate} from '../release-gates';
import {selectedVehicleToken,shoppingFiltersFromMessages,serviceDiscovery,redactCreditScore} from './shopping';
import {colorPivotReply,rankComparables,agingThreshold} from './aging';
import {needsContext,needsFromMessages} from './needs';
import {daveSalesPrompt} from './sales-brain';
import {guardReply} from './vehicle-chat-guard';
import {shopperGreeting,initialGreetingMessages} from '@/lib/consumer/qr-welcome';
const sign=z.string().regex(/^[a-f0-9]{32}$/);const secret=z.string().regex(/^[a-f0-9]{64}$/);
const criteria=z.object({text:z.string().max(200).default(''),condition:z.enum(['','new','used','cpo']).default(''),maxPrice:z.number().nonnegative().max(10000000).nullable().default(null),maxMileage:z.number().int().nonnegative().max(2000000).nullable().default(null),sort:z.enum(['recommended','price','aged']).default('recommended')});
function client(url:string|undefined,key:string|undefined){if(!url||!key)throw Error('Dave connection is unavailable');return createClient<Database>(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{const headers=new Headers(init?.headers);if(key.startsWith('sb_')&&headers.get('Authorization')===`Bearer ${key}`)headers.delete('Authorization');headers.set('apikey',key);return fetch(input,{...init,headers});}}});}
export type QrContext={dealer:string;logo:string|null;assistant?:string;sign:string;campaign:string;placement:string;journey:string;test:boolean;serviceTrade:boolean;greeting:string;tradeScript:string;maxAgeHours:number;feedSuccess:string|null};
export type ChatMessage={role:'dave'|'customer';body:string};
export type DealerVehicle={id:string;title:string;vin:string|null;stock:string|null;price:number|null;mileage:number|null;condition:string;bodyStyle:string|null;engine:string|null;drivetrain:string|null;options:Json;specsVerified:boolean;lastSeen:string|null;daysInStock:number|null;photoId:string|null};
export type DealerInventory={vehicles:DealerVehicle[];total:number;page:number;test:boolean;freshnessHours:number;feedSuccess:string|null};
export const qrChatContext=createServerFn({method:'GET'}).inputValidator(d=>z.object({token:sign}).parse(d)).handler(async({data})=>{const sb=client(process.env['SUPABASE_URL'],process.env['SUPABASE_PUBLISHABLE_KEY']);const r=await sb.rpc('dave_qr_context',{_sign_token:data.token});if(r.error)throw Error('Dave is unavailable');return r.data as unknown as QrContext|null;});
const vtok=z.string().regex(/^[a-f0-9]{16}$/);
type StartResult={secret:string;context:QrContext;messages:ChatMessage[];selectedVehicleToken?:string|null;queued?:boolean};
/** Account-bound start on the existing sign chat storage; the database binds caller, dealer sign and optional same-store vehicle. */
export const qrChatStart=createServerFn({method:'POST'}).inputValidator(d=>z.object({token:sign,entry:z.enum(['website','qr']).default('qr'),vehicle:vtok.nullable().default(null),guest:z.boolean().default(false)}).parse(d)).handler(async({data})=>{let r:{data:unknown;error:unknown};if(data.guest){if(data.entry!=='website')throw Error('Guest chat is not available here');await requireSignAccess(null,data.token);r=await client(process.env['SUPABASE_URL'],process.env['SUPABASE_PUBLISHABLE_KEY']).rpc('dave_qr_start',{_sign_token:data.token});}else{const {getRequestHeader}=await import('@tanstack/react-start/server');const userSb=createClient<Database>(process.env['SUPABASE_URL']!,process.env['SUPABASE_PUBLISHABLE_KEY']!,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:getRequestHeader('Authorization')??''}}});await requireSignShopper(userSb,null);r=await bindingRpc(userSb)('dave_qr_start_verified',{_sign_token:data.token,_entry:data.entry,_vehicle_token:data.vehicle});}if(r.error)throw Error((r.error as {message?:string}).message??'Chat unavailable');const result=r.data as StartResult;return {...result,messages:initialGreetingMessages(result.messages,shopperGreeting({dealer:result.context.dealer,source:data.entry,...(result.context.assistant?{assistant:result.context.assistant}:{})}))};});
/** Reload/return: this account's live chat on this sign, with a freshly rotated secret; null when none. */
export const qrChatResume=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(d=>z.object({token:sign}).parse(d)).handler(async({data,context})=>{await requireSignShopper(context.supabase,null);const r=await bindingRpc(context.supabase)('dave_qr_resume_verified',{_sign_token:data.token});if(r.error)throw Error('Chat unavailable');return (r.data as StartResult|null)??null;});
async function rankedSignInventory(access:string,c:z.infer<typeof criteria>,page:number):Promise<DealerInventory>{
 const sb=client(process.env['SUPABASE_URL'],process.env['SUPABASE_PUBLISHABLE_KEY']);
 const read=async(p:number)=>{const r=await sb.rpc('dave_qr_inventory',{_secret:access,_criteria:{...c,sort:c.sort==='recommended'?'aged':c.sort} as Json,_page:p});if(r.error)throw Error(r.error.message);return r.data as unknown as DealerInventory;};
 const first=await read(c.sort==='recommended'?0:page);
 if(c.sort!=='recommended')return first;
 const {authorizeShopping}=await import('./shopping.server');const ctx=await authorizeShopping({kind:'sign',access});
 const {supabaseAdmin:a}=await import('@/integrations/supabase/client.server');
 const cfg=await a.from('dave_agent_versions').select('config').eq('dealership_id',ctx.dealerId).eq('state','published').maybeSingle();
 if(first.total>6000)throw Error('Inventory is too large for a complete comparable ranking; choose a narrower search');
 const rows=[...first.vehicles];for(let p=1;p<Math.ceil(first.total/12);p++)rows.push(...(await read(p)).vehicles);
 const ranked=rankComparables(rows.map(v=>({...v,token:v.id})),agingThreshold(cfg.data?.config));
 return {...first,page,vehicles:ranked.slice(page*12,page*12+12).map(({token:_token,...v})=>v)};
}
export const qrChatInventory=createServerFn({method:'POST'}).inputValidator(d=>z.object({guest:sign.optional(),secret,criteria,page:z.number().int().min(0).max(500).default(0)}).parse(d)).handler(async({data})=>{await requireSignAccess(data.secret,data.guest);return rankedSignInventory(data.secret,data.criteria,data.page);});
export const qrChatTurn=createServerFn({method:'POST'}).inputValidator(d=>z.object({guest:sign.optional(),secret,request:z.string().uuid(),message:z.string().trim().min(1).max(1000),criteria,entry:z.enum(['website','qr']).optional(),input:z.enum(['voice','text','select']).optional()}).parse(d)).handler(async({data})=>{await requireSignAccess(data.secret,data.guest);
 requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED,'Customer chat');
 const {shoppingInventory,authorizeShopping}=await import('./shopping.server');
 const entry={kind:'sign' as const,access:data.secret};const ctx=await authorizeShopping(entry);
 const selected=selectedVehicleToken([...ctx.transcript,{role:'customer',body:data.message}],'');
 const messages=[...ctx.transcript,{role:'customer',body:data.message}];
 const filters=shoppingFiltersFromMessages(messages);
 if(data.criteria.sort==='aged')filters.sort='aged';
 if(data.criteria.sort==='price')filters.sort='price_asc';
 const shop=await shoppingInventory(entry,filters,selected||null);
 const {supabaseAdmin:a}=await import('@/integrations/supabase/client.server');
 const prior=ctx.signChatId?await a.from('dave_qr_chats').select('last_request,last_response,turns,conversation_id').eq('id',ctx.signChatId).maybeSingle():null;
 if(prior?.data?.last_request===data.request)return prior.data.last_response as unknown as {reply:string;inventory:DealerInventory};
 if(prior?.data?.conversation_id)throw Error('Your request is queued for the team; Dave is paused');
 if(!ctx.signChatId||!prior?.data)throw Error('Chat access expired or invalid');
 // Admit the turn (per-chat cap, pacing, idempotency) BEFORE any paid AI call.
 const sb=client(process.env['SUPABASE_URL'],process.env['SUPABASE_PUBLISHABLE_KEY']);const r=await sb.rpc('dave_qr_turn',{_secret:data.secret,_request:data.request,_message:redactCreditScore(data.message),_criteria:data.criteria as Json});if(r.error)throw Error(r.error.message);
 const {generateResponse}=await import('@lovable.dev/ai-gateway');
 const {acquisitionTurn}=await import('./acquisition.server');
 const acquisitionReply=await acquisitionTurn(entry,messages);
 const service=acquisitionReply??serviceDiscovery(data.message)??colorPivotReply(shop.preferences.hasColorAlternatives,false);
 const intel=selected?await (await import('./vehicle-intel.server')).vehicleIntel(selected):null;
 if(!service)await (await import('./shopping.server')).admitPublicAi(entry,'text');
 const ai=service?null:await generateResponse({model:'openai/gpt-6-astra',reasoning:{effort:'low'},instructions:daveSalesPrompt(ctx.dealer,'en')+'\nShopping requests (body style, budget as a price ceiling) are filters: suggest matching SHOPPING vehicles with their listed price, or ask one short clarifier; never treat a budget as a financing question. After giving value, or when the shopper shows clear intent (availability, test drive, follow-up), offer once to connect them with the team and point to the "Request team follow-up" button to share name and preferred contact with consent. Never ask for contact details in chat or claim a request was sent.',input:JSON.stringify({ENTRY:'dealership signage',VEHICLE:shop.active,INTEL:intel,SHOPPING:shop.vehicles,PREFERENCES:shop.preferences,NEEDS:needsContext(needsFromMessages(messages),shop.active,shop.vehicles,true),recent:ctx.transcript.slice(-16),shopper:redactCreditScore(data.message)})});
 const body=service??ai?.output.flatMap(i=>i.type==='message'?i.content.flatMap(c=>c.type==='output_text'?[c.text]:[]):[]).join('')??'';
 const safe=acquisitionReply??guardReply(body,{price:shop.active?.price??null,msrp:null,mileage:shop.active?.mileage??null,listed:shop.vehicles.map(v=>v.price),stated:data.message});
 const response={...(r.data as unknown as {reply:string;inventory:DealerInventory}),reply:safe,inventory:await rankedSignInventory(data.secret,data.criteria,0)};
 // Existing RPC owns turn admission/idempotency; replace only this request's appended reply.
 if(ctx.signChatId&&prior?.data){const transcript=[...ctx.transcript,{role:'customer',body:redactCreditScore(data.message),...(data.entry?{entry:data.entry}:{}),...(data.input?{input:data.input}:{})},{role:'dave',body:safe}];const updated=await a.from('dave_qr_chats').update({transcript:transcript as Json,last_response:response as unknown as Json}).eq('id',ctx.signChatId).eq('last_request',data.request).eq('turns',prior.data.turns+1).select('id');if(updated.error||!updated.data?.length)throw Error('Conversation changed. Please refresh before continuing');}
 return response;
});
export const qrChatSubmit=createServerFn({method:'POST'}).inputValidator(d=>z.object({guest:sign.optional(),secret,input:z.object({name:z.string().trim().min(1).max(80),email:z.union([z.literal(''),z.string().email().max(200)]),phone:z.string().max(40),consent:z.literal(true),tradeConsent:z.boolean(),trade:z.object({year:z.number().int().min(1900).max(2100).nullable(),make:z.string().max(60),model:z.string().max(60),mileage:z.number().int().nonnegative().max(2000000).nullable()}),vehicleId:z.string().uuid().nullable(),interest:z.string().max(300),appointmentKind:z.enum(['none','appraisal','test_drive']),entry:z.enum(['website','qr']).optional(),presence:z.enum(['on_lot','online','unstated']).optional(),requestedTime:z.string().max(200)})}).parse(d)).handler(async({data})=>{await requireSignAccess(data.secret,data.guest);requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED,'Customer submission');const sb=client(process.env['SUPABASE_URL'],process.env['SUPABASE_PUBLISHABLE_KEY']);const r=await sb.rpc('dave_qr_submit',{_secret:data.secret,_input:data.input as Json});if(r.error)throw Error(r.error.message);return r.data as unknown as {queued:boolean;test:boolean};});
export const qrChatPhoto=createServerFn({method:'POST'}).inputValidator(d=>z.object({guest:sign.optional(),secret,photoId:z.string().uuid()}).parse(d)).handler(async({data})=>{await requireSignAccess(data.secret,data.guest);const sb=client(process.env['SUPABASE_URL'],process.env['SUPABASE_PUBLISHABLE_KEY']);const checked=await sb.rpc('dave_qr_photo_path',{_secret:data.secret,_photo:data.photoId});if(checked.error||!checked.data)return null;const {supabaseAdmin}=await import('@/integrations/supabase/client.server');const result=await supabaseAdmin.storage.from('vehicle-photos').createSignedUrl(checked.data,300);return result.data?.signedUrl??null;});