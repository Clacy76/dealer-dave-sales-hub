/** Disposable local Postgres required; no managed credentials, provider calls or live messages. */
import {execFileSync} from 'node:child_process';
import {beforeAll,describe,expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({query:null as null|((sql:string)=>string),rpc:vi.fn(),adminRpc:vi.fn(),generate:vi.fn(),from:vi.fn(),context:vi.fn(),inventory:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{let validate=(x:unknown)=>x;const b={middleware:()=>b,inputValidator:(fn:typeof validate)=>{validate=fn;return b;},handler:(fn:(x:unknown)=>unknown)=>(a:{data:unknown})=>fn({...a,data:validate(a.data)})};return b;}}));
vi.mock('@tanstack/react-start/server',()=>({getRequestHeader:()=> 'Bearer synthetic-fixture'}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({rpc:m.rpc,auth:{getUser:async()=>({error:null,data:{user:{id:'00000000-0000-4000-8000-000000000001',email:'pat@example.test',email_confirmed_at:'2026-11-23'}}})}})}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc:m.adminRpc,from:m.from}}));
vi.mock('@/lib/consumer/qr-entry',async original=>({...await original<object>(),entryReady:()=>true,QR_SIGN_BINDING_READY:true}));
vi.mock('./shopping.server',()=>({authorizeShopping:m.context,shoppingInventory:m.inventory,admitPublicAi:vi.fn()}));
vi.mock('./acquisition.server',()=>({acquisitionTurn:async()=>null}));
vi.mock('@lovable.dev/ai-gateway',()=>({generateResponse:m.generate}));
import {qrChatStart,qrChatTurn} from './qr.functions';
type Result={secret:string;reply?:string};
type Handler=(a:{data:unknown})=>Promise<Result>;
const uid='00000000-0000-4000-8000-000000000001',sign='8024f169ea109987e14907f0eb65a5a2',dealer='18e41ad9-fe06-407b-9533-d02c7c1830b9';
const quote=(x:unknown)=>`'${JSON.stringify(x).replaceAll("'","''")}'::jsonb`;
const str=(x:unknown)=>`'${String(x).replaceAll("'","''")}'`;
beforeAll(()=>{
 execFileSync('python3',['-c',"import sys;sys.path.insert(0,'tests/sql');from hiline_verified_intake_test import initialize;initialize()"],{cwd:process.cwd(),env:{PATH:process.env['PATH']??''}});
 m.query=sql=>execFileSync('psql',['-h','/tmp/hiline-fixture/socket','-p','55461','-U','fixture','-d','postgres','-X','-Atq','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',env:{PATH:process.env['PATH']??''}}).trim();
 const run=(fn:string,args:Record<string,unknown>,service=false)=>{if(!m.query)throw Error('fixture absent');const entries=Object.entries(args).map(([k,v])=>`${k}=>${v===null?'NULL':typeof v==='object'?quote(v):str(v)}`);try{return {error:null,data:JSON.parse(m.query(`SET test.uid='${uid}';SET test.role='${service?'service_role':'authenticated'}';SET ROLE ${service?'service_role':'authenticated'};SELECT to_json(${fn}(${entries.join(',')}));`))};}catch(e){return {error:e,data:null};}};
 m.rpc.mockImplementation((fn,args)=>Promise.resolve(run(fn,args)));m.adminRpc.mockImplementation((fn,args)=>Promise.resolve(run(fn,args,true)));
 m.context.mockImplementation(async(entry:{access:string})=>{if(!m.query)throw Error('fixture absent');const row=JSON.parse(m.query(`SELECT row_to_json(c) FROM dave_qr_chats c WHERE secret_hash=encode(sha256(convert_to(${str(entry.access)},'UTF8')),'hex');`));return {dealerId:dealer,dealer:'Hi Line Motors',transcript:row.transcript,signChatId:row.id,test:false,salesperson:null};});
 m.from.mockImplementation((table:string)=>{let id:string|null=null;const result=()=>{if(!m.query)throw Error('fixture absent');if(table==='dave_agent_versions')return {data:null,error:null};const row=m.query(`SELECT row_to_json(t) FROM ${table} t ${id?`WHERE id=${str(id)}`:''} LIMIT 1;`);return {data:row?JSON.parse(row):null,error:null};};const b={select:()=>b,eq:(key:string,value:string)=>{if(key==='id')id=value;return b;},maybeSingle:async()=>result()};return b;});
 const vehicle={token:'478afec8180147ba',title:'2020 Fixture SUV',price:24900,mileage:null,seats:null,body:'SUV',features:[],photo:null,lastSeen:'2026-11-23',vin:null,stock:null};
 m.inventory.mockImplementation(async entry=>({ctx:await m.context(entry),active:null,vehicles:[vehicle],preferences:{hasColorAlternatives:false},total:1}));
 m.generate.mockImplementation(async({input}:{input:string})=>{const request=JSON.parse(input) as {shopper:string};return {output:[{type:'message',content:[{type:'output_text',text:/financ/i.test(request.shopper)?'Financing depends on verified inputs and lender approval; the team can review your request.':'Hi Line has a current SUV listed at $24,900. What size SUV would you like?'}]}]};});
});
describe.skipIf(process.env['HILINE_LOCAL_SQL_FIXTURE']!=='1')('actual Hi Line verified handlers with local CRM storage and mocked AI',()=>{
 it('starts one consented linked inquiry and answers SUVs/budget without the finance fallback',async()=>{
  const start=await(qrChatStart as unknown as Handler)({data:{token:sign,entry:'website',contact:{name:'Pat',phone:'2145550123',consent:true}}});
  for(const [i,message] of ['I am looking for an SUV','SUV under $25k','Can you help with financing?'].entries()){
   m.query?.("UPDATE dave_qr_chats SET last_turn_at=now()-interval '3 seconds';");
   const request=`00000000-0000-4000-8000-${String(5000+i).padStart(12,'0')}`;
   const result=await(qrChatTurn as unknown as Handler)({data:{secret:start.secret,request,message,criteria:{text:'SUV',condition:'',maxPrice:null,maxMileage:null,sort:'price'},entry:'website',input:'text'}});
   expect(result.reply).toContain(i===2?'lender approval':'$24,900');
   const retry=await(qrChatTurn as unknown as Handler)({data:{secret:start.secret,request,message,criteria:{text:'SUV',sort:'price'}}});expect(retry.reply).toBe(result.reply);
  }
  expect(m.query?.('SELECT count(*) FROM customers;')).toBe('1');expect(m.query?.('SELECT count(*) FROM conversations;')).toBe('1');expect(m.query?.('SELECT count(*) FROM conversation_messages WHERE qr_request_id IS NOT NULL;')).toBe('6');expect(m.generate).toHaveBeenCalledTimes(3);
 });
});
