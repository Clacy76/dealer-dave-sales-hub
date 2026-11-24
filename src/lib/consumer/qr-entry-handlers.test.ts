import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mock=vi.hoisted(()=>({getUser:vi.fn(),rpc:vi.fn(),connect:vi.fn(),header:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b={middleware:()=>b,inputValidator:()=>b,handler:(fn:unknown)=>fn};return b;}}));
vi.mock('@tanstack/react-start/server',()=>({getRequestHeader:mock.header,setResponseHeader:vi.fn()}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({auth:{getUser:mock.getUser},rpc:mock.rpc})}));
import {vehicleChatStart,vehicleChatTurn,vehicleChatSubmit,claimVehicleChats} from '@/lib/dave/vehicle-chat.functions';
import {qrChatStart,qrChatInventory,qrChatTurn,qrChatSubmit,qrChatPhoto} from '@/lib/dave/qr.functions';
import {shoppingSearch} from '@/lib/dave/shopping.functions';
import {daveSpeakChat} from '@/lib/dave/voice-tts.functions';
import {bindLiveConnection,type LiveSocket} from '@/lib/dave/live-relay.server';
vi.mock('@/lib/consumer/qr-entry',async o=>({...(await o<typeof import('@/lib/consumer/qr-entry')>()),HILINE_WEBSITE_BINDING_READY:false})); // these tests pin the switched-off gate
const context={supabase:{auth:{getUser:mock.getUser}}};
type Handler=(args:{data:unknown;context:typeof context})=>Promise<unknown>;
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('SUPABASE_URL','https://fixture.invalid');vi.stubEnv('SUPABASE_PUBLISHABLE_KEY','fixture');mock.header.mockReturnValue('Bearer fixture');mock.getUser.mockResolvedValue({error:null,data:{user:{id:'fixture',email:'shopper@example.test',email_confirmed_at:'2026-11-21'}}});});
afterEach(()=>{vi.unstubAllEnvs();vi.useRealTimers();});
describe('actual QR server entry handlers check verified identity before legacy RPCs or paid work',()=>{
  it.each([
    ['showroom inventory',qrChatInventory,{secret:'a'.repeat(64)}],['showroom turn',qrChatTurn,{secret:'a'.repeat(64)}],['showroom submit',qrChatSubmit,{secret:'a'.repeat(64)}],['showroom photo',qrChatPhoto,{secret:'a'.repeat(64)}],
    ['shared website inventory',shoppingSearch,{entry:{kind:'sign',access:'b'.repeat(64)}}],
  ])('%s refuses a chat secret the database says is not this verified account\u2019s',async(_name,fn,data)=>{
    mock.rpc.mockResolvedValue({data:false,error:null});
    await expect((fn as unknown as Handler)({data,context})).rejects.toThrow('different or expired');
    expect(mock.rpc).toHaveBeenCalledTimes(1);expect(mock.rpc.mock.calls[0]?.[0]).toBe('dave_qr_verified_access');
  });
  it.each([
    ['showroom start',qrChatStart,{token:'a'.repeat(32),entry:'qr',vehicle:null}],['showroom turn',qrChatTurn,{secret:'a'.repeat(64)}],
  ])('%s rejects a shopper without a verified email before any chat call',async(_name,fn,data)=>{
    mock.getUser.mockResolvedValue({error:null,data:{user:{id:'fixture',email:'shopper@example.test'}}});
    await expect((fn as unknown as Handler)({data,context})).rejects.toThrow('Verify your email');
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it('rejects an unverified identity before a direct vehicle start',async()=>{
    mock.getUser.mockResolvedValue({error:null,data:{user:{id:'fixture',email:'shopper@example.test'}}});
    await expect((vehicleChatStart as unknown as Handler)({data:{token:'478afec8180147ba'},context})).rejects.toThrow('Verify your email');
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it.each([
    ['vehicle start',vehicleChatStart,{token:'478afec8180147ba'}],['vehicle turn',vehicleChatTurn,{}],['vehicle submit',vehicleChatSubmit,{}],['legacy claim',claimVehicleChats,{secrets:[]}],
    ['vehicle speech',daveSpeakChat,{}],['shared vehicle inventory',shoppingSearch,{entry:{kind:'vehicle',access:'a'.repeat(64)}}],
  ])('vehicle QR %s rejects a shopper without a verified email before any chat call',async(_name,fn,data)=>{
    mock.getUser.mockResolvedValue({error:null,data:{user:{id:'fixture',email:'shopper@example.test'}}});
    await expect((fn as unknown as Handler)({data,context})).rejects.toThrow('Verify your email');
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it('vehicle QR start reaches the chat only after the email is verified',async()=>{
    mock.rpc.mockResolvedValue({data:null,error:{message:'Chat unavailable'}});
    await expect((vehicleChatStart as unknown as Handler)({data:{token:'478afec8180147ba',lang:'en'},context})).rejects.toThrow();
    expect(mock.getUser).toHaveBeenCalledOnce();expect(mock.rpc).toHaveBeenCalledWith('vehicle_chat_start',{_token:'478afec8180147ba',_lang:'en'});
  });
  it('rejects a stolen showroom session token under another account rather than attaching anonymous history',async()=>{
    mock.rpc.mockResolvedValue({data:false,error:null});
    await expect((shoppingSearch as unknown as Handler)({data:{entry:{kind:'sign',access:'c'.repeat(64)},selected:'478afec8180147ba'},context})).rejects.toThrow('different or expired');
    expect(mock.rpc.mock.calls.every(c=>c[0]==='dave_qr_verified_access')).toBe(true);
  });
  it('rejects a direct voice handshake without configured credentials before any session read or gateway call',async()=>{
    vi.useFakeTimers();let receive:((data:unknown)=>void)|undefined;const sent:string[]=[];const tasks:Promise<unknown>[]=[];
    const socket:LiveSocket={readyState:1,send:data=>sent.push(data),close:vi.fn(),onMessage:fn=>{receive=fn;},onClose:vi.fn(),onError:vi.fn()};
    bindLiveConnection(socket,{baseURL:'',key:'',liveModel:'',backendModel:'',authURL:'',authKey:''},{waitUntil:task=>tasks.push(task)},mock.connect);
    if(!receive)throw new Error('Voice handler not registered');
    receive(JSON.stringify({type:'app.start',sdp:'fixture sdp',accessToken:'a'.repeat(64)}));await Promise.all(tasks);
    expect(sent.some(event=>event.includes('app.error'))).toBe(true);expect(mock.rpc).not.toHaveBeenCalled();expect(mock.connect).not.toHaveBeenCalled();
    vi.clearAllTimers();
  });
});