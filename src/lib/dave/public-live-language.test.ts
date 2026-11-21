import { afterEach, describe, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({rpc:vi.fn(),shop:vi.fn(),facts:vi.fn(),intel:vi.fn(),admit:vi.fn()}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({rpc:mocks.rpc})}));
vi.mock('./shopping.server',()=>({shoppingInventory:mocks.shop,admitPublicAi:mocks.admit}));
vi.mock('@/lib/qr/vehicle-facts.server',()=>({qrVehicleFacts:mocks.facts}));
vi.mock('./vehicle-intel.server',()=>({vehicleIntel:mocks.intel}));
// Post-admission language fixture; actual public voice denial is tested in consumer/qr-entry-handlers.test.ts.
vi.mock('@/lib/consumer/qr-entry',()=>({requireQrVerifiedContract:vi.fn()}));
import { bindLiveConnection, type LiveSocket } from './live-relay.server';
import * as languageHelpers from './public-chat-language';
afterEach(()=>vi.restoreAllMocks());
describe('actual live startup language (no provider calls)',()=>{
 it.each(['en','es'] as const)('carries %s into session and opening without changing voice',async language=>{
  const opening = vi.spyOn(languageHelpers,'liveOpeningInstruction');
  mocks.rpc.mockImplementation(async name=>({error:null,data:name==='vehicle_chat_get'?{token:'aaaaaaaaaaaaaaaa',dealer:'Hiline Motors',title:'Mercedes-Benz Maybach S 600',language:language==='es'?'en':'es',turns:0,transcript:[]}:true}));
  mocks.shop.mockResolvedValue({});mocks.facts.mockResolvedValue({title:'Mercedes-Benz Maybach S 600',trim:null,available:true});mocks.intel.mockResolvedValue(null);mocks.admit.mockResolvedValue(undefined);
  let receive:(s:string)=>void=()=>{};let provider:(s:string)=>void=()=>{};
  const sent:Array<Record<string,any>>=[];
  const gateway:LiveSocket={readyState:1,send:s=>sent.push(JSON.parse(s)),close:()=>{},onMessage:f=>{provider=s=>f(s);},onClose:()=>{},onError:()=>{}};
  const browser:LiveSocket={readyState:1,send:()=>{},close:()=>{},onMessage:f=>{receive=s=>f(s);},onClose:()=>{},onError:()=>{}};
  const tasks:Promise<unknown>[]=[];
  bindLiveConnection(browser,{baseURL:'https://example.test',key:'fixture',liveModel:'openai/gpt-live-1',backendModel:'openai/gpt-6-astra',authURL:'https://example.test',authKey:'fixture'},{waitUntil:p=>tasks.push(p)},async()=>gateway);
  receive(JSON.stringify({type:'app.start',sdp:'fixture',accessToken:'a'.repeat(64),language}));
  await tasks[0];
  const session=sent.find(e=>e['type']==='session.start')?.['session'];
  expect(session.audio.output.voice).toBe('meridian');
  expect(session.instructions).toContain(language==='es'?'Latin American Spanish':'American English');
  expect(session.instructions).toContain('Mercedes-Benz Maybach S 600');
  provider(JSON.stringify({type:'gateway.session.created',session:{id:'fixture'}}));receive(JSON.stringify({type:'app.ready'}));
  expect(opening).toHaveBeenCalledExactlyOnceWith('Hiline Motors',language,{vehicle:'Mercedes-Benz Maybach S 600'});
  expect(sent.filter(e=>e['type']==='session.instructions.append')).toHaveLength(1);
  receive(JSON.stringify({type:'session.close'}));provider(JSON.stringify({type:'session.closed'}));
 });
});