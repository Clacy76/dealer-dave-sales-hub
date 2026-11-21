import {beforeEach,describe,expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({getUser:vi.fn(),from:vi.fn(),send:vi.fn(),select:vi.fn(),eq:vi.fn(),one:vi.fn(),limit:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{let validate=(d:unknown)=>d;const b={middleware:()=>b,inputValidator:(fn:(d:unknown)=>unknown)=>{validate=fn;return b;},handler:(fn:(a:unknown)=>unknown)=>(a:{data?:unknown;context:unknown})=>fn({...a,data:validate(a.data)})};return b;}}));
vi.mock('@tanstack/react-start/server',()=>({setResponseHeader:vi.fn(),getRequestHeader:vi.fn()}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/lib/email-templates/send-email',()=>({sendTemplateEmail:m.send}));
import {emailMyShopperChat,myShopperChats} from './my-chats.functions';
const id='11111111-1111-4111-8111-111111111111',request='22222222-2222-4222-8222-222222222222';
const context={supabase:{auth:{getUser:m.getUser},from:m.from}};
type H=(args:{data?:unknown;context:typeof context})=>Promise<unknown>;
beforeEach(()=>{vi.clearAllMocks();m.getUser.mockResolvedValue({error:null,data:{user:{id:'verified-shopper',email:'Verified@example.test',email_confirmed_at:'2026-11-21'}}});const q={select:m.select,eq:m.eq,maybeSingle:m.one,order:()=>q,limit:m.limit};m.from.mockReturnValue(q);m.select.mockReturnValue(q);m.eq.mockReturnValue(q);m.one.mockResolvedValue({error:null,data:{id,transcript:[{role:'customer',body:'TEST question'},{role:'dave',body:'TEST answer'}]}});m.send.mockResolvedValue({sent:true});});
describe('account-linked transcript access and requested email delivery',()=>{
  it('never emails an empty, greeting-only or unfinished session',async()=>{
    for(const transcript of [[],[{role:'dave',body:'Opening'}],[{role:'customer',body:'Question'}]]){
      m.one.mockResolvedValue({error:null,data:{id,transcript}});
      await expect((emailMyShopperChat as unknown as H)({data:{chatId:id,requestId:request},context})).rejects.toThrow('Finish an exchange');
    }
    expect(m.send).not.toHaveBeenCalled();
  });
  it('sends only a fixed authenticated retrieval link to the verified email',async()=>{
    const result=await (emailMyShopperChat as unknown as H)({data:{chatId:id,requestId:request},context});
    expect(result).toEqual({sent:true});expect(m.eq).toHaveBeenCalledWith('consumer_user_id','verified-shopper');
    expect(m.send).toHaveBeenCalledWith('shopper-chat-link','verified@example.test',{templateData:{url:`https://newlook.dealeriq.co/my-chats?chatId=${id}`},idempotencyKey:`shopper-chat-link:verified-shopper:${id}:${request}`});
  });
  it('rejects browser-supplied recipients, URLs and transcript bodies',async()=>{
    expect(()=> (emailMyShopperChat as unknown as H)({data:{chatId:id,requestId:request,email:'attacker@example.test',url:'https://attacker.test'},context})).toThrow();expect(m.send).not.toHaveBeenCalled();
  });
  it('denies cross-account or unlinked historical chats without sending mail',async()=>{
    m.one.mockResolvedValue({error:null,data:null});await expect((emailMyShopperChat as unknown as H)({data:{chatId:id,requestId:request},context})).rejects.toThrow('not in your account');expect(m.send).not.toHaveBeenCalled();
  });
  it('requires confirmed non-anonymous identity and never reads another principal’s rows',async()=>{
    m.getUser.mockResolvedValue({error:null,data:{user:{id:'u',email:'x@example.test'}}});await expect((myShopperChats as unknown as H)({context})).rejects.toThrow('Verify your email');expect(m.from).not.toHaveBeenCalled();
  });
  it('returns only customer/assistant transcript turns without auto-claim or contact columns',async()=>{
    m.limit.mockResolvedValue({error:null,data:[{id,vehicle_title:'TEST vehicle',dealer_name:'TEST dealer',created_at:'2026-11-21',transcript:[{role:'system',body:'private'},{role:'customer',body:'TEST question'},{role:'dave',body:'TEST answer'}]}]});
    const result=await (myShopperChats as unknown as H)({context});
    expect(result).toEqual([{id,vehicle_title:'TEST vehicle',dealer_name:'TEST dealer',created_at:'2026-11-21',transcript:[{role:'customer',body:'TEST question'},{role:'dave',body:'TEST answer'}]}]);expect(m.select).toHaveBeenCalledWith('id,vehicle_title,dealer_name,created_at,transcript');
  });
  it('preserves suppression and uses the same event key on a retry',async()=>{
    m.send.mockResolvedValue({sent:false,reason:'recipient_suppressed'});const args={data:{chatId:id,requestId:request},context};
    expect(await (emailMyShopperChat as unknown as H)(args)).toEqual({sent:false,reason:'recipient_suppressed'});await (emailMyShopperChat as unknown as H)(args);
    expect(m.send.mock.calls[0]?.[2]).toEqual(m.send.mock.calls[1]?.[2]);
  });
});