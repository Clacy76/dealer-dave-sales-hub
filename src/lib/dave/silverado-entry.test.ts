import { beforeEach, describe, expect, it, vi } from 'vitest';
import { vehicleGuidance } from './vehicle-guidance';
import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
const m=vi.hoisted(()=>({rpc:vi.fn(),shop:vi.fn(),facts:vi.fn(),intel:vi.fn(),ai:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b={inputValidator:()=>b,middleware:()=>b,handler:(fn:unknown)=>fn};return b;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({rpc:m.rpc})}));
vi.mock('./shopping.server',()=>({shoppingInventory:m.shop}));
vi.mock('@/lib/qr/vehicle-facts.server',()=>({qrVehicleFacts:m.facts}));
vi.mock('./vehicle-intel.server',()=>({vehicleIntel:m.intel}));
vi.mock('./vehicle-guidance.server',()=>({publicVehicleGuidance:async(messages:{role:string;body:string}[],facts:PublicVehicleView,lang:'en'|'es')=>vehicleGuidance(messages,facts,{source:'fixture',verified:{'engine code':'L84',drivetrain:'4WD'},unknown:[]},lang)}));
vi.mock('@lovable.dev/ai-gateway',()=>({generateResponse:m.ai}));
import { vehicleChatTurn } from './vehicle-chat.functions';
import { answerQuestion } from './live-relay.server';
const token='478afec8180147ba';
const f:PublicVehicleView={title:'2019 Chevrolet Silverado 1500',trim:'RST',vin:'3GCUYEED9KG199745',stock:'199745',mileage:84036,price:26998,msrp:null,color:'Northsky Blue Metallic',interior:null,condition:'used',available:true,specs:['5.3L 8 Cylinders'],options:[],photos:[]};
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('SUPABASE_URL','https://fixture.invalid');vi.stubEnv('SUPABASE_PUBLISHABLE_KEY','fixture');m.facts.mockResolvedValue(f);m.rpc.mockImplementation(async(name:string)=>({error:null,data:name==='vehicle_chat_get'?{token,transcript:[],turns:0,dealer:'Hi Line Motors',title:f.title}:true}));m.shop.mockResolvedValue({ctx:{transcript:[],originalToken:token},active:null,vehicles:[],preferences:{hasColorAlternatives:false}});});
describe('normal public text and live voice delegation (no production requests)',()=>{
  it.each(['How much can it tow?','What is the OTD price?','OTD Texas ZIP 75001'])('same grounded response for %s',async question=>{
    const handler=vehicleChatTurn as unknown as (args:{data:{secret:string;message:string;lang:'en'}})=>Promise<{reply:string;activeToken:string}>;
    const text=await handler({data:{secret:'fixture',message:question,lang:'en'}});
    const voice=await answerQuestion([{role:'user',content:question}],{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{runID:'fixture',sessionID:'fixture',delegationID:'fixture'},new AbortController().signal,()=>{},{facts:f,dealer:'Hi Line Motors',secret:'fixture',language:'en'});
    expect(text.reply).toBe(voice);expect(text.activeToken).toBe(token);expect(m.rpc).toHaveBeenCalledWith('vehicle_chat_append',expect.objectContaining({_dave:text.reply}));expect(m.ai).not.toHaveBeenCalled();expect(m.intel).not.toHaveBeenCalled();
  });
  it('fails closed before guidance on wrong-store selection or expired access',async()=>{
    m.shop.mockRejectedValue(new Error('Vehicle no longer available'));
    const handler=vehicleChatTurn as unknown as (args:{data:{secret:string;message:string;lang:'en'}})=>Promise<unknown>;
    await expect(handler({data:{secret:'fixture',message:'OTD',lang:'en'}})).rejects.toThrow('no longer available');expect(m.facts).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalledWith('vehicle_chat_append',expect.anything());
  });
});