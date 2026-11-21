import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), eq: vi.fn(), one: vi.fn(), limit: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: m.rpc }) }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: m.from } }));
import { authorizeShopping } from '@/lib/dave/shopping.server';
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv('SUPABASE_URL','https://fixture.invalid'); vi.stubEnv('SUPABASE_PUBLISHABLE_KEY','fixture');
  m.rpc.mockResolvedValue({error:null,data:[{display_name:'Verified Rep'}]});
  m.from.mockImplementation((table:string) => {
    const q = {select:()=>q,eq:(...args:unknown[])=>{m.eq(table,...args);return q;},maybeSingle:()=>m.one(table),limit:()=>m.limit(table)};
    return q;
  });
  m.one.mockImplementation(async(table:string)=>({data:table==='business_cards'?{dealership_id:'dealer-a',user_id:'rep-a',display_name:'Verified Rep'}:{name:'Verified Dealer'}}));
  m.limit.mockResolvedValue({data:[{id:'membership-a'}]});
});
afterEach(()=>vi.unstubAllEnvs());
describe('existing salesperson card authorization (read-only fixtures)',()=>{
  it('preserves verified rep and dealer without inventing an original vehicle',async()=>{
    const result=await authorizeShopping({kind:'card',access:'fixturecard'});
    expect(m.rpc).toHaveBeenCalledWith('public_card',{_token:'fixturecard'});
    expect(m.eq).toHaveBeenCalledWith('business_cards','active',true);
    expect(m.eq).toHaveBeenCalledWith('memberships','dealership_id','dealer-a');
    expect(m.eq).toHaveBeenCalledWith('memberships','user_id','rep-a');
    expect(m.eq).toHaveBeenCalledWith('memberships','active',true);
    expect(result).toMatchObject({dealerId:'dealer-a',dealer:'Verified Dealer',salesperson:'Verified Rep',originalToken:null,transcript:[]});
  });
  it('rejects invalid cards before privileged reads',async()=>{
    m.rpc.mockResolvedValue({error:{message:'denied'},data:null});
    await expect(authorizeShopping({kind:'card',access:'badcard'})).rejects.toThrow('unavailable');expect(m.from).not.toHaveBeenCalled();
  });
  it('rejects a rep without active membership at that dealer',async()=>{
    m.limit.mockResolvedValue({data:[]});
    await expect(authorizeShopping({kind:'card',access:'fixturecard'})).rejects.toThrow('salesperson is unavailable');
    expect(m.one).not.toHaveBeenCalledWith('dealerships');
  });
});