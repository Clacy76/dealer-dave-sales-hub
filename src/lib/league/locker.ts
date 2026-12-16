import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { HelmetPick, HelmetPicks } from "./rules";

/** Every chosen helmet at one dealership. Row-level security limits it to people who may view that league. */
export const leagueHelmetsQuery = (dealershipId: string) => queryOptions({
  queryKey: ["league-helmets", dealershipId], staleTime: 60_000,
  queryFn: async (): Promise<HelmetPicks> => {
    const { data, error } = await supabase.from("league_helmets").select("user_id, shell, grill").eq("dealership_id", dealershipId);
    if (error) throw error;
    return Object.fromEntries((data ?? []).map((r) => [r.user_id, { shell: r.shell, grill: r.grill }]));
  },
});
/** Chosen helmets for drawing. Decoration only, so a failed read just falls back to the automatic colours. */
export function useHelmetPicks(dealershipId: string): HelmetPicks { return useQuery(leagueHelmetsQuery(dealershipId)).data ?? {}; }

/** Saves the signed-in person's own helmet; the database refuses anyone else's and any dealership they cannot open. */
export function useSaveHelmet(dealershipId: string) {
  const qc = useQueryClient();
  return async (userId: string, pick: HelmetPick) => {
    const key = leagueHelmetsQuery(dealershipId).queryKey;
    const before = qc.getQueryData(key);
    qc.setQueryData(key, { ...(before ?? {}), [userId]: pick });
    const { error } = await supabase.rpc("league_set_helmet", { _d: dealershipId, _shell: pick.shell, _grill: pick.grill });
    if (error) { qc.setQueryData(key, before); throw error; }
  };
}

export type ScheduleGame = { home: string; away: string | null; home_name: string; away_name: string | null };
/** Who plays whom this week, for anyone in the dealership's league. Names only, never points. */
export const leagueScheduleQuery = (dealershipId: string, week: string | null) => queryOptions({
  queryKey: ["league-schedule", dealershipId, week], staleTime: 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("league_schedule", week ? { _d: dealershipId, _week: week } : { _d: dealershipId });
    if (error) throw error;
    return (data ?? []) as unknown as ScheduleGame[];
  },
});
