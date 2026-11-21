import { beforeEach, describe, expect, it, vi } from 'vitest';
const mock=vi.hoisted(()=>({rpc:vi.fn(),shop:vi.fn(),facts:vi.fn(),intel:vi.fn(),visit:vi.fn(),acquisition:vi.fn(),ai:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const builder={inputValidator:()=>builder,middleware:()=>builder,handler:(fn:unknown)=>fn};return builder;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
// Post-admission domain fixtures only; real denial coverage lives in consumer/qr-entry-handlers.test.ts.
vi.mock('@/lib/consumer/qr-entry.server',()=>({requireQrShopper:vi.fn(async()=>{})}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({rpc:mock.rpc})}));
vi.mock('./shopping.server',()=>({shoppingInventory:mock.shop}));
vi.mock('@/lib/qr/vehicle-facts.server',()=>({qrVehicleFacts:mock.facts}));
vi.mock('./vehicle-intel.server',()=>({vehicleIntel:mock.intel}));
vi.mock('./visit.server',()=>({visitTurn:mock.visit}));
vi.mock('./acquisition.server',()=>({acquisitionTurn:mock.acquisition}));
vi.mock('@lovable.dev/ai-gateway',()=>({generateResponse:mock.ai}));
import { vehicleChatTurn } from './vehicle-chat.functions';
import { answerQuestion } from './live-relay.server';
const token='aaaaaaaaaaaaaaaa';
const history=[{role:'customer',body:'I need an SUV with 7 seats under $30000'},{role:'dave',body:'Got it.'}];
beforeEach(()=>{
  vi.clearAllMocks();vi.stubEnv('SUPABASE_URL','https://test.example');vi.stubEnv('SUPABASE_PUBLISHABLE_KEY','test');
  mock.acquisition.mockResolvedValue(null);
  mock.rpc.mockImplementation(async(name:string)=>({data:name==='vehicle_chat_get'?{token,transcript:history,turns:2,dealer:'TEST dealer',title:'TEST SUV'}:true,error:null}));
  mock.shop.mockResolvedValue({ctx:{transcript:history,originalToken:token},active:null,vehicles:[],preferences:{hasColorAlternatives:false},timezone:'America/Chicago'});
  mock.facts.mockResolvedValue({title:'TEST SUV',trim:null,available:true,price:null,msrp:null,mileage:null,condition:'used',color:'Blue',interior:null,vin:null,stock:'TEST-ONLY',specs:[],options:[],photos:[]});
  mock.intel.mockResolvedValue(null);mock.visit.mockResolvedValue('Your request has been sent to the team. They still need to confirm.');
});
describe('production text and realtime delegation entry paths (fully mocked)',()=>{
  it('actual text and voice execute service acquisition before shopping finance or visit logic',async()=>{
    mock.acquisition.mockResolvedValue('Happy to help while you wait. What year is your vehicle?');
    const handler=vehicleChatTurn as unknown as (arg:{context:{supabase:unknown};data:{secret:string;message:string;lang:'en'}})=>Promise<{reply:string}>;
    const text=await handler({context:{supabase:{}},data:{secret:'test',message:'Here for an oil change',lang:'en'}});
    const voice=await answerQuestion([{role:'user',content:'Here for an oil change'}],{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{runID:'test',sessionID:'test',delegationID:'test'},new AbortController().signal,()=>{}, {facts:await mock.facts(),dealer:'TEST dealer',secret:'test'});
    expect(text.reply).toBe(voice);expect(mock.acquisition).toHaveBeenCalledTimes(2);expect(mock.visit).not.toHaveBeenCalled();expect(mock.ai).not.toHaveBeenCalled();
  });
  it('text calls the execution boundary, persists its exact result, and does not ask AI to invent success',async()=>{
    // createServerFn builder is isolated above; invoke the actual server handler body.
    const handler=vehicleChatTurn as unknown as (arg:{context:{supabase:unknown};data:{secret:string;message:string;lang:'en'}})=>Promise<{reply:string}>;
    const r=await handler({context:{supabase:{}},data:{secret:'test',message:'Yes',lang:'en'}});
    expect(mock.visit).toHaveBeenCalledWith('test',token,[...history,{role:'customer',body:'Yes'}],null,'America/Chicago');
    expect(mock.rpc).toHaveBeenCalledWith('vehicle_chat_append',expect.objectContaining({_dave:r.reply}));
    expect(mock.ai).not.toHaveBeenCalled();
  });
  it('voice delegates simple affirmative answers to the same real execution boundary with remembered requirements',async()=>{
    const facts=await mock.facts();
    const messages=[{role:'user' as const,content:'I need an SUV with 7 seats under $30000'},{role:'assistant' as const,content:'Would you like to test drive it while you are here?'},{role:'user' as const,content:'Yes'}];
    const result=await answerQuestion(messages,{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{runID:'test',sessionID:'test',delegationID:'test'},new AbortController().signal,()=>{}, {facts,dealer:'TEST dealer',secret:'test'});
    expect(mock.shop.mock.calls[0]?.[1]).toMatchObject({body:'suv',minSeats:7,maxPrice:30000});
    expect(mock.visit).toHaveBeenCalledWith('test',token,expect.arrayContaining([{role:'customer',body:'Yes'}]),null,'America/Chicago');
    expect(result).toContain('sent');expect(mock.ai).not.toHaveBeenCalled();
  });
  it('voice returns tool failure rather than rewording it into a success',async()=>{
    mock.visit.mockResolvedValue('I couldn’t send that request, so it isn’t confirmed.');
    const result=await answerQuestion([{role:'user',content:'Yes'}],{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{runID:'test',sessionID:'test',delegationID:'test'},new AbortController().signal,()=>{}, {facts:await mock.facts(),dealer:'TEST dealer',secret:'test'});
    expect(result).toContain('couldn’t send');expect(mock.ai).not.toHaveBeenCalled();
  });
  it('text and voice offer the same conditional color pivot without invented savings',async()=>{
    mock.visit.mockResolvedValue(null);mock.shop.mockResolvedValue({ctx:{transcript:history,originalToken:token},active:null,vehicles:[],preferences:{hasColorAlternatives:true},timezone:'America/Chicago'});
    const handler=vehicleChatTurn as unknown as (arg:{context:{supabase:unknown};data:{secret:string;message:string;lang:'en'}})=>Promise<{reply:string}>;
    const text=await handler({context:{supabase:{}},data:{secret:'test',message:'Blue only please',lang:'en'}});
    const voice=await answerQuestion([{role:'user',content:'Blue only please'}],{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{runID:'test',sessionID:'test',delegationID:'test'},new AbortController().signal,()=>{}, {facts:await mock.facts(),dealer:'TEST dealer',secret:'test'});
    expect(text.reply).toBe(voice);expect(voice).toContain('Any savings would need the team’s confirmation');expect(mock.ai).not.toHaveBeenCalled();
  });
});