import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isSport, type Sport } from "./rules";

/** The manager-locked sport for one dealership week; future weeks inherit the dealership default. */
export const leagueSportQuery = (dealershipId: string, week: string | null = null) => queryOptions({
  queryKey: ["league-sport", dealershipId, week],
  queryFn: async (): Promise<Sport> => {
    const { data, error } = await supabase.rpc("league_game_sport", week ? { _d: dealershipId, _week: week } : { _d: dealershipId });
    if (error) throw error;
    return isSport(data) ? data : "baseball";
  },
});

/** Only the manager page calls setSport. The RPC repeats the tenant, role and open-week checks. */
export function useLeagueSport(dealershipId: string, week: string | null = null) {
  const qc = useQueryClient();
  const q = useQuery(leagueSportQuery(dealershipId, week));
  const mutation = useMutation({
    mutationFn: async (sport: Sport) => {
      const { data, error } = await supabase.rpc("league_set_sport", { _d: dealershipId, _sport: sport, ...(week ? { _week: week } : {}) });
      if (error) throw error;
      return data;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["league-sport", dealershipId] }); },
  });
  return {
    sport: q.data ?? "baseball",
    setSport: (sport: Sport) => { if (sport !== q.data && !mutation.isPending) mutation.mutate(sport); },
    saving: mutation.isPending,
    loading: q.isPending,
    readError: q.error,
    error: mutation.error instanceof Error ? mutation.error.message : null,
  };
}
