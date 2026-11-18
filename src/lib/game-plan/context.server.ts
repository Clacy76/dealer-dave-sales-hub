import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { PlanState } from './model';
export async function readGamePlanContext(sb: SupabaseClient<Database>, dealer: string) {
 const {data,error}=await sb.rpc('game_plan_read',{_d:dealer});
 if(error)return {available:false,reason:'Daily plan unavailable. Never infer targets or completion.'};
 const state=data as PlanState;
 return {available:true,today:state.today,timezone:state.timezone,plan:state.plan?.published_at ? state.plan : null,
  rules:'Only the published dealer-local plan is assigned. Numeric progress is SELF-REPORTED, not verified calls/posts. Task completion is a checklist record, not evidence of calls or publication. Remind about own assigned targets and posting. Draft social copy only; save/review/approval/manual confirmation use the existing Marketing Studio. Never execute outbound or claim published status.'};
}