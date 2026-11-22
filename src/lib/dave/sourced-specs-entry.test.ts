import { beforeEach, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({rpc:vi.fn(),shop:vi.fn(),facts:vi.fn(),ai:vi.fn(),fetch:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b={inputValidator:()=>b,middleware:()=>b,handler:(h:unknown)=>h};return b;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/lib/consumer/qr-entry.server',()=>({requireQrShopper:vi.fn(async()=>{})}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({rpc:m.rpc})}));
vi.mock('./shopping.server',()=>({shoppingInventory:m.shop}));
vi.mock('@/lib/qr/vehicle-facts.server',()=>({qrVehicleFacts:m.facts}));
vi.mock('@lovable.dev/ai-gateway',()=>({generateResponse:m.ai}));
import { vehicleChatTurn } from './vehicle-chat.functions';
import { answerQuestion } from './live-relay.server';
const token='478afec8180147ba';
const f={title:'2019 Chevrolet Silverado 1500',trim:'RST',vin:'3GCUYEED9KG199745',stock:'199745',mileage:84036,price:26998,msrp:null,color:'Blue',interior:null,condition:'used',available:true,specs:['5.3L 8 Cylinders'],options:[],photos:[]};
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('SUPABASE_URL','https://fixture.invalid');vi.stubEnv('SUPABASE_PUBLISHABLE_KEY','fixture');m.facts.mockResolvedValue(f);m.rpc.mockImplementation(async(name:string)=>({error:null,data:name==='vehicle_chat_get'?{token,transcript:[],turns:0,dealer:'Hi Line Motors',title:f.title}:true}));m.shop.mockResolvedValue({ctx:{transcript:[],originalToken:token},active:null,vehicles:[],preferences:{}});vi.stubGlobal('fetch',m.fetch);m.fetch.mockResolvedValue(new Response(JSON.stringify({Results:[{ModelYear:'2019',Make:'CHEVROLET',Model:'Silverado',Series:'1500',EngineModel:'L84',DisplacementL:'5.3',EngineCylinders:'8',ErrorCode:'0'}]})));});
// Post-admission fixtures only: real QR admission remains fail-closed, never relaxed here.
it('actual public text and delegated voice answer the same sourced horsepower before discovery/paid AI',async()=>{
 m.fetch.mockImplementation(async()=>new Response(JSON.stringify({Results:[{ModelYear:'2019',Make:'CHEVROLET',Model:'Silverado',Series:'1500',EngineModel:'L84',DisplacementL:'5.3',EngineCylinders:'8',ErrorCode:'0'}]})));
 const handler=vehicleChatTurn as unknown as (a:{context:{supabase:unknown};data:{secret:string;message:string;lang:'en'}})=>Promise<{reply:string}>;
 const text=await handler({context:{supabase:{}},data:{secret:'fixture',message:'What is the horsepower?',lang:'en'}});
 const voice=await answerQuestion([{role:'user',content:'What is the horsepower?'}],{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{runID:'fixture',sessionID:'fixture',delegationID:'fixture'},new AbortController().signal,()=>{},{facts:f,dealer:'Hi Line Motors',secret:'fixture',language:'en'});
 expect(text.reply).toBe(voice);expect(voice).toContain('355 hp');expect(voice).toContain('not VIN build proof');expect(m.ai).not.toHaveBeenCalled();expect(m.rpc).toHaveBeenCalledWith('vehicle_chat_append',expect.objectContaining({_dave:text.reply}));
});
it('selected-vehicle denial precedes specifications read and transcript append',async()=>{
 m.shop.mockRejectedValue(new Error('Vehicle no longer available'));const handler=vehicleChatTurn as unknown as (a:{context:{supabase:unknown};data:{secret:string;message:string;lang:'en'}})=>Promise<unknown>;
 await expect(handler({context:{supabase:{}},data:{secret:'fixture',message:'horsepower',lang:'en'}})).rejects.toThrow('no longer available');expect(m.fetch).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalledWith('vehicle_chat_append',expect.anything());
});
