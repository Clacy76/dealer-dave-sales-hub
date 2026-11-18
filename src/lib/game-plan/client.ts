import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { PlanState } from './model';
// New additive RPC contracts are kept here until generated database types refresh.
type Params = Record<string, string | number | boolean | unknown[]>;
type Rpc = (name: string, args: Params) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
export async function planRpc<T>(name: string,args: Params): Promise<T> {
 const {data,error}=await (supabase.rpc as unknown as Rpc)(name,args); if(error)throw new Error(error.message);return data as T;
}
export const dailyPlan = (dealer: string) => queryOptions({queryKey:['game-plan',dealer],refetchInterval:15000,queryFn:()=>planRpc<PlanState>('game_plan_read',{_d:dealer})});