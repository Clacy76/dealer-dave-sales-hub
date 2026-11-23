import {describe,expect,it,vi} from 'vitest';
import {handleOpen,summarizeOpens,type OpenDeps} from './website-chat-opens';
const H='18e41ad9-fe06-407b-9533-d02c7c1830b9',O='https://www.hilinemotorsinc.com',V='11111111-1111-4111-8111-111111111111';
const req=(body:unknown,origin:string|null=O)=>new Request('https://x/api/public/website-chat/open',{method:'POST',headers:origin?{Origin:origin}:{},body:typeof body==='string'?body:JSON.stringify(body)});
const deps=(p:Partial<OpenDeps>={}):OpenDeps=>({enabled:true,record:vi.fn(async()=>'counted' as const),...p});
describe('website chat opens endpoint',()=>{
  it('counts a valid open from the reviewed Hi Line site',async()=>{const d=deps();const r=await handleOpen(req({dealer:H,visit:V,vehicle:true}),d);expect(r.status).toBe(200);expect(d.record).toHaveBeenCalledWith({dealer:H,origin:O,visit:V,vehicle:true});expect(r.headers.get('Access-Control-Allow-Origin')).toBe(O);});
  it('rejects unknown sites',async()=>{const d=deps();expect((await handleOpen(req({dealer:H,visit:V,vehicle:false},'https://evil.example'),d)).status).toBe(403);expect(d.record).not.toHaveBeenCalled();});
  it('rejects a dealer that does not match the site',async()=>{const d=deps();expect((await handleOpen(req({dealer:'00000000-0000-4000-8000-000000000002',visit:V,vehicle:false}),d)).status).toBe(400);expect(d.record).not.toHaveBeenCalled();});
  it('refuses personal or extra fields',async()=>{const d=deps();expect((await handleOpen(req({dealer:H,visit:V,vehicle:false,email:'a@b.c'}),d)).status).toBe(400);});
  it('caps body size',async()=>{expect((await handleOpen(req('x'.repeat(300)),deps())).status).toBe(413);});
  it('stays off until activated',async()=>{const d=deps({enabled:false});expect((await handleOpen(req({dealer:H,visit:V,vehicle:false}),d)).status).toBe(503);expect(d.record).not.toHaveBeenCalled();});
  it('reports retries as duplicate and floods as limited',async()=>{expect((await handleOpen(req({dealer:H,visit:V,vehicle:false}),deps({record:async()=>'duplicate'}))).status).toBe(200);expect((await handleOpen(req({dealer:H,visit:V,vehicle:false}),deps({record:async()=>'limited'}))).status).toBe(429);});
  it('sums daily opens without touching chat sessions',()=>{expect(summarizeOpens([{day:'2026-11-24',opens:3,opens_with_vehicle:1},{day:'2026-11-25',opens:2,opens_with_vehicle:2}])).toEqual({opens:5,withVehicle:3});});
});
