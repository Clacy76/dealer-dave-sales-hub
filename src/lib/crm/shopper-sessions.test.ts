import {describe,expect,it,vi,beforeEach} from 'vitest';
import {sessionActivity,sessionDetail,completedSessionDetail,type ShopperSession} from './shopper-sessions';
const m=vi.hoisted(()=>({rpc:vi.fn(),from:vi.fn(),headers:vi.fn(),queries:[] as {table:string;columns:string;filters:Record<string,string>}[],role:'owner',rows:[] as Record<string,unknown>[]}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b={middleware:()=>b,inputValidator:()=>b,handler:(fn:unknown)=>fn};return b;}}));
vi.mock('@tanstack/react-start/server',()=>({setResponseHeader:m.headers}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
import {shopperSessionList,shopperSessionTranscript} from './shopper-sessions.functions';
const dealer='18e41ad9-fe06-407b-9533-d02c7c1830b9',other='9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
const id='ec1b268d-6f49-4c11-9d9e-850f3bcb70aa';
const context={userId:'fixture-user',supabase:{rpc:m.rpc,from:m.from}};
const list=shopperSessionList as unknown as (args:{data:{dealershipId:string};context:typeof context})=>Promise<{sessions:ShopperSession[];capped:boolean}>;
const detail=shopperSessionTranscript as unknown as (args:{data:{dealershipId:string;kind:'vehicle'|'website';id:string};context:typeof context})=>Promise<ReturnType<typeof sessionDetail>&{turns:number;conversationId:string|null}>;
beforeEach(()=>{
  vi.clearAllMocks();m.queries=[];m.role='owner';
  m.rows=[{id,table:'vehicle_chats',dealership_id:dealer,vehicle_title:'2019 Chevrolet Silverado 1500 RST',created_at:'2026-11-21T18:09:43Z',expires_at:'2026-12-05T18:09:43Z',turns:3,conversation_id:null,transcript:[{role:'dave',body:'Hello'},{role:'customer',body:'Towing?'},{role:'dave',body:'Configuration required'}]}];
  m.rpc.mockResolvedValue({data:true,error:null});
  m.from.mockImplementation((table:string)=>{
    const query={table,columns:'',filters:{} as Record<string,string>};m.queries.push(query);
    const result=()=>({error:null,data:m.rows.filter(r=>r['table']===table&&Object.entries(query.filters).every(([k,v])=>r[k]===v)&&(table!=='dave_qr_chats'||m.role==='owner'||m.role==='sales_manager'||r['assigned_to']===context.userId))});
    const b={select:(columns:string)=>{query.columns=columns;return b;},eq:(key:string,value:string)=>{query.filters[key]=value;return b;},order:()=>b,limit:async()=>result(),maybeSingle:async()=>({...result(),data:result().data[0]??null})};return b;
  });
});
describe('authorized saved shopper session reads',()=>{
  it('returns historical unlinked Silverado without creating a CRM thread or selecting secrets/contact/transcripts in the sidebar',async()=>{
    const result=await list({data:{dealershipId:dealer},context});expect(result.sessions).toHaveLength(1);expect(result.sessions[0]).toMatchObject({id,turns:3,conversationId:null,lastActiveAt:null});
    for(const q of m.queries){expect(q.filters['dealership_id']).toBe(dealer);expect(q.columns).not.toMatch(/secret|contact|transcript|\*/);}
    expect(m.rpc).toHaveBeenCalledWith('is_member',{_user_id:context.userId,_dealership_id:dealer});expect(m.headers).toHaveBeenCalledWith('Cache-Control','no-store');
  });
  it('reads saved completed turns again when polling, without inventing a second thread',async()=>{
    const before=await detail({data:{dealershipId:dealer,kind:'vehicle',id},context});expect(before.turns).toBe(1);
    const row=m.rows[0];if(!row)throw Error('Fixture missing');row['turns']=4;row['transcript']=[...(row['transcript'] as unknown[]),{role:'customer',body:'Axle?'},{role:'dave',body:'Not confirmed'}];
    const after=await detail({data:{dealershipId:dealer,kind:'vehicle',id},context});expect(after.turns).toBe(2);expect(after.messages).toHaveLength(5);expect(after.conversationId).toBeNull();
  });
  it('rejects a nonmember before either table is queried',async()=>{
    m.rpc.mockResolvedValue({data:false,error:null});await expect(list({data:{dealershipId:dealer},context})).rejects.toThrow('membership');await expect(detail({data:{dealershipId:dealer,kind:'vehicle',id},context})).rejects.toThrow('membership');expect(m.from).not.toHaveBeenCalled();
  });
  it('does not retrieve another dealership session by guessing its id',async()=>{
    await expect(detail({data:{dealershipId:other,kind:'vehicle',id},context})).rejects.toThrow('not available');expect(m.queries[0]?.filters).toEqual({dealership_id:other,id});
  });
  it('preserves RLS-provided consultant vehicle scope and assigned-only website access; no platform bypass',async()=>{
    m.role='consultant';m.rows.push({...m.rows[0],id:'website-id',table:'dave_qr_chats',last_turn_at:null,test:false,revoked_at:null});
    const result=await list({data:{dealershipId:dealer},context});expect(result.sessions.map(s=>s.kind)).toEqual(['vehicle']);
    await expect(detail({data:{dealershipId:dealer,kind:'website',id:'website-id'},context})).rejects.toThrow('not available');
    const site=m.rows[1];if(!site)throw Error('Fixture missing');site['assigned_to']=context.userId;expect((await list({data:{dealershipId:dealer},context})).sessions).toHaveLength(2);
  });
});
describe('truthful session metadata',()=>{
  it('publishes voice/text turns only once their saved assistant reply arrives',()=>{
    const partial=[{role:'dave',body:'Opening'},{role:'customer',body:'Voice question',input:'voice'}];
    expect(completedSessionDetail(partial)).toMatchObject({completedTurns:0,messages:[{role:'dave',body:'Opening',input:'unknown'}]});
    const complete=completedSessionDetail([...partial,{role:'dave',body:'Saved answer'},{role:'customer',body:'Text question',input:'text'}]);
    expect(complete.completedTurns).toBe(1);expect(complete.messages).toHaveLength(3);expect(complete.messages[1]?.input).toBe('voice');
    expect(completedSessionDetail([...partial,{role:'dave',body:'Saved answer'},{role:'customer',body:'Text question',input:'text'},{role:'dave',body:'Second saved answer'}]).completedTurns).toBe(2);
  });
  it('retains only customer/assistant turns and actual input/source tags',()=>{
    const result=sessionDetail([{role:'note',body:'Private staff note'},{role:'customer',body:'Hi',entry:'website',input:'voice'},{role:'dave',body:'Hello'},{role:'system',body:'Internal'}]);
    expect(result.messages).toHaveLength(2);expect(result.messages[0]?.input).toBe('voice');expect(result.channel).toBe('website');expect(sessionDetail([{role:'customer',body:'Hello'}]).channel).toBe('unknown');
  });
  it('does not invent historical vehicle last-active or active status from creation/voice counters',()=>{
    const s:ShopperSession={id,kind:'vehicle',title:'Silverado',createdAt:'2026-11-21T18:00:00Z',lastActiveAt:null,turns:3,conversationId:null,test:false,expired:false,channel:'qr'};
    const now=Date.parse('2026-11-21T19:00:00Z');expect(sessionActivity(s,null,now)).toEqual({lastAt:null,recent:false,observed:false});
    expect(sessionActivity(s,'2026-11-21T18:59:30Z',now).recent).toBe(true);expect(sessionActivity(s,'2026-11-21T18:57:00Z',now).recent).toBe(false);
  });
});