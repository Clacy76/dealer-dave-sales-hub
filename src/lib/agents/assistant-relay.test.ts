import { beforeEach, afterEach, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({connect:vi.fn(),stream:vi.fn(),read:vi.fn(),access:vi.fn()}));
vi.mock("@lovable.dev/ai-gateway",()=>({connectLive:mocks.connect,streamResponse:mocks.stream}));
vi.mock("./access",()=>({canUseExecutive:mocks.access}));
vi.mock("./executive-data.server",()=>({readExecutiveData:mocks.read}));
vi.mock("@supabase/supabase-js",()=>({createClient:()=>({auth:{getUser:async()=>({data:{user:{id:"rep"}},error:null})},from:()=>({select:()=>({eq:()=>({single:async()=>({data:{assistant_name:"Scout"},error:null})})})})})}));
import { bindLiveConnection, type LiveSocket } from "./assistant-live.server";
import { academyLaunch } from "@/lib/academy/launch";

function eventQueue() {
  const values: unknown[]=[]; let wake: (()=>void)|undefined; let closed=false;
  return {push(value:unknown){values.push(value);wake?.();},close(){closed=true;wake?.();},async *[Symbol.asyncIterator](){while(!closed || values.length){if(values.length)yield values.shift();else await new Promise<void>(r=>{wake=r;});}}};
}
beforeEach(()=>{vi.useFakeTimers();vi.clearAllMocks();mocks.access.mockResolvedValue(true);});
afterEach(()=>vi.useRealTimers());
it("delegates automatic Academy turns, retains correction history, and closes on End without writes",async()=>{
  const queue=eventQueue(); const commands: object[]=[];
  const gateway={send:vi.fn(async(c:object)=>{commands.push(c);}),close:vi.fn(async()=>queue.close()),[Symbol.asyncIterator]:queue[Symbol.asyncIterator]};
  mocks.connect.mockResolvedValue(gateway);
  const result={tool:"academy",academy:academyLaunch(),vehicles:[],customers:[],appointments:[],conversations:[],testInventory:false};mocks.read.mockResolvedValue(result);
  mocks.stream.mockImplementation(async(input:{input:unknown[]})=>({async *[Symbol.asyncIterator](){const last=input.input[input.input.length-1];if(last && typeof last==="object" && "type" in last && last.type==="function_call_output")yield {type:"response.completed",response:{status:"completed",output:[{type:"message",role:"assistant",content:[{type:"output_text",text:"Sign in to Academy; progress is unavailable until connected."}]}]}};else yield {type:"response.completed",response:{status:"completed",output:[{type:"function_call",name:"workspace_lookup",call_id:"lookup",arguments:'{"message":"Open Academy"}'}]}};}}));
  let receive:(data:unknown)=>void=()=>{};const events: {type:string;result?:unknown}[]=[];
  const browser:LiveSocket={readyState:1,send:data=>events.push(JSON.parse(data)),close:vi.fn(),onMessage:f=>{receive=f;},onClose:()=>{},onError:()=>{}};
  bindLiveConnection(browser,{authURL:"https://fixture.invalid",authKey:"fixture",liveModel:"openai/gpt-live-1",backendModel:"openai/gpt-6.1-terra"},{waitUntil:task=>{void task.catch(()=>{});}});
  receive(JSON.stringify({type:"app.start",sdp:"fixture",accessToken:"fixture-session-token-only",dealershipId:"18e41ad9-fe06-407b-9533-d02c7c1830b9"}));
  await vi.advanceTimersByTimeAsync(0);
  expect(mocks.connect).toHaveBeenCalledOnce();
  queue.push({type:"gateway.session.created",session:{id:"session"}});queue.push({type:"session.input_transcript.delta",delta:"Open Academy",start_ms:1,end_ms:2});queue.push({type:"session.delegation.created",delegation:{id:"first",target:"client"},offset_ms:2});
  await vi.advanceTimersByTimeAsync(700);
  expect(mocks.read).toHaveBeenCalledOnce();expect(events.find(e=>e.type==="app.assistant.result")?.result).toEqual(result);
  // A spoken follow-up creates another delegation, not another Start/Send UI action.
  queue.push({type:"session.input_transcript.delta",delta:"Actually, my last lesson?",start_ms:4,end_ms:6});queue.push({type:"session.delegation.created",delegation:{id:"second",target:"client"},offset_ms:6});await vi.advanceTimersByTimeAsync(700);
  expect(mocks.connect).toHaveBeenCalledOnce();expect(mocks.read).toHaveBeenCalledTimes(2);
  expect(commands.filter(c=>"type" in c && c.type==="session.commentary.append").length).toBeGreaterThanOrEqual(2);
  // Interruptions never close capture or start replacement sessions.
  expect(gateway.close).not.toHaveBeenCalled();
  receive(JSON.stringify({type:"session.close"}));await vi.advanceTimersByTimeAsync(0);
  expect(gateway.close).toHaveBeenCalled();
});
it("blocks unauthorized startup before a paid voice connection",async()=>{
  mocks.access.mockResolvedValue(false);let receive:(data:unknown)=>void=()=>{};
  const events:{type:string}[]=[];bindLiveConnection({readyState:1,send:s=>events.push(JSON.parse(s)),close:vi.fn(),onMessage:f=>{receive=f;},onClose:()=>{},onError:()=>{}},{authURL:"https://fixture.invalid",authKey:"fixture",liveModel:"openai/gpt-live-1",backendModel:"openai/gpt-6.1-terra"},{waitUntil:task=>{void task.catch(()=>{});}});
  receive(JSON.stringify({type:"app.start",sdp:"fixture",accessToken:"fixture-session-token-only",dealershipId:"18e41ad9-fe06-407b-9533-d02c7c1830b9"}));await vi.advanceTimersByTimeAsync(0);
  expect(mocks.connect).not.toHaveBeenCalled();expect(events.some(e=>e.type==="app.error")).toBe(true);
});