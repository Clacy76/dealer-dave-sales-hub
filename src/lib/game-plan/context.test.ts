import {describe,it,expect,vi} from 'vitest';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Database} from '@/integrations/supabase/types';
import {readGamePlanContext} from './context.server';
import {resolveExecutiveTool} from '@/lib/agents/executive';
describe('shared daily assistant context',()=>{
 it('reads exact authorized tenant published targets without changing data',async()=>{const rpc=vi.fn().mockResolvedValue({data:{today:'2026-11-18',timezone:'America/Chicago',manager:false,plan:{published_at:'2026-11-18T12:00:00Z',targets:[{quantity:25,label:'Calls',reported:12}]}},error:null});const r=await readGamePlanContext({rpc} as unknown as SupabaseClient<Database>,'store-a');expect(rpc).toHaveBeenCalledWith('game_plan_read',{_d:'store-a'});expect(r.plan?.targets[0]?.quantity).toBe(25);expect(r.rules).toContain('SELF-REPORTED');});
 it('never presents drafts as assigned plans',async()=>{const r=await readGamePlanContext({rpc:vi.fn().mockResolvedValue({data:{plan:{published_at:null}},error:null})} as unknown as SupabaseClient<Database>,'store-a');expect(r.plan).toBeNull();});
 it('does not invent context on a rejected read',async()=>{const r=await readGamePlanContext({rpc:vi.fn().mockResolvedValue({error:{message:'denied'}})} as unknown as SupabaseClient<Database>,'store-b');expect(r.available).toBe(false);});
 it('routes game plan questions to read-only lookup',()=>expect(resolveExecutiveTool('What are my targets in the game plan?')).toBe('gameplan'));
 it('does not route publishing to a read/draft action',()=>expect(resolveExecutiveTool('publish LinkedIn post')).toBe('unavailable'));
});