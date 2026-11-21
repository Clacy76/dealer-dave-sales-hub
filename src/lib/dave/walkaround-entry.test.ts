import { beforeEach, describe, expect, it, vi } from 'vitest';
import { walkaroundReply } from './walkaround';
import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
import type { ShoppingVehicle } from './shopping';
const m=vi.hoisted(()=>({rpc:vi.fn(),shop:vi.fn(),facts:vi.fn(),ai:vi.fn(),intel:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b={inputValidator:()=>b,middleware:()=>b,handler:(fn:unknown)=>fn};return b;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
// Post-admission domain fixtures only; real denial coverage lives in consumer/qr-entry-handlers.test.ts.
vi.mock('@/lib/consumer/qr-entry.server',()=>({requireQrShopper:vi.fn(async()=>{})}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({rpc:m.rpc})}));
vi.mock('./shopping.server',()=>({shoppingInventory:m.shop}));
vi.mock('@/lib/qr/vehicle-facts.server',()=>({qrVehicleFacts:m.facts}));
vi.mock('./vehicle-intel.server',()=>({vehicleIntel:m.intel}));
vi.mock('@lovable.dev/ai-gateway',()=>({generateResponse:m.ai}));
vi.mock('./walkaround.server',()=>({publicWalkaroundReply:async(messages:{role:string;body:string}[],vehicle:PublicVehicleView,inventory:ShoppingVehicle[],lookup:boolean,lang:'en'|'es')=>walkaroundReply(messages,vehicle,null,inventory,lookup,lang)}));
import { vehicleChatTurn } from './vehicle-chat.functions';
import { answerQuestion } from './live-relay.server';
const token='478afec8180147ba';const vehicle:PublicVehicleView={title:'2019 Chevrolet Silverado 1500',trim:'RST',vin:'3GCUYEED9KG199745',stock:'199745',price:26998,msrp:null,mileage:84036,color:null,interior:null,condition:'used',available:true,specs:[],options:[],photos:[]};
let history:{role:string;body:string}[]=[];
beforeEach(()=>{vi.clearAllMocks();history=[];vi.stubEnv('SUPABASE_URL','https://fixture.invalid');vi.stubEnv('SUPABASE_PUBLISHABLE_KEY','fixture');m.facts.mockResolvedValue(vehicle);m.rpc.mockImplementation(async(name:string)=>({error:null,data:name==='vehicle_chat_get'?{token,transcript:history,turns:history.filter(t=>t.role==='customer').length,dealer:'Hi Line Motors',title:vehicle.title}:true}));m.shop.mockImplementation(async()=>({ctx:{transcript:history,originalToken:token},vehicles:[],active:null,preferences:{hasColorAlternatives:false}}));});
const handler=vehicleChatTurn as unknown as (args:{context:{supabase:unknown};data:{secret:string;message:string;lang:'en'|'es'}})=>Promise<{reply:string;activeToken:string}>;
describe('actual normal QR text/live tour handlers',()=>{
  it('uses the same complete persisted seven-stop journey for text and voice without paid generation',async()=>{
    for(const question of ['Walk me around this vehicle','I use it for work and tools','My tools do not fit','Yes','Prefer not to share a price range','Next','Next','Next','Next','Next','Next']) {
      const text=await handler({context:{supabase:{}},data:{secret:'fixture',message:question,lang:'en'}});
      const voice=await answerQuestion([{role:'user',content:question}],{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{runID:'fixture',sessionID:'fixture',delegationID:'fixture'},new AbortController().signal,()=>{},{facts:vehicle,dealer:'Hi Line Motors',secret:'fixture',language:'en'});
      expect(text.reply).toBe(voice);expect(text.activeToken).toBe(token);expect(m.rpc).toHaveBeenCalledWith('vehicle_chat_append',expect.objectContaining({_dave:text.reply}));history.push({role:'customer',body:question},{role:'dave',body:text.reply});
    }
    expect(history.at(-1)?.body).toContain('Walkaround 7/7');expect(m.ai).not.toHaveBeenCalled();expect(m.intel).not.toHaveBeenCalled();
  });
  it('never bypasses alternative vehicle tenant checks on a failed selection',async()=>{
    m.shop.mockRejectedValue(new Error('Choose an available vehicle from this dealership'));
    await expect(handler({context:{supabase:{}},data:{secret:'fixture',message:`[Vehicle selection: ${'a'.repeat(16)}] Walk me around this vehicle`,lang:'en'}})).rejects.toThrow('this dealership');expect(m.facts).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalledWith('vehicle_chat_append',expect.anything());
  });
});