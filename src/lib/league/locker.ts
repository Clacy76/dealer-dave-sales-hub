import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { HelmetPick, HelmetPicks } from "./rules";

const LOGOS = "league-logos";
const LINK_SECONDS = 3600;
/** Every chosen helmet at one dealership. Row-level security limits it to people who may view that league. */
export const leagueHelmetsQuery = (dealershipId: string) => queryOptions({
  // Logo links last an hour; the list is re-read well before that so a shown link never expires.
  queryKey: ["league-helmets", dealershipId], staleTime: 20 * 60_000, refetchInterval: 20 * 60_000,
  queryFn: async (): Promise<HelmetPicks> => {
    const { data, error } = await supabase.from("league_helmets").select("user_id, shell, grill, logo_path").eq("dealership_id", dealershipId);
    if (error) throw error;
    const rows = data ?? [];
    const paths = rows.flatMap((r) => (r.logo_path ? [r.logo_path] : []));
    const links = new Map<string, string>();
    if (paths.length) {
      // A logo that cannot be linked is simply left off the helmet.
      const signed = await supabase.storage.from(LOGOS).createSignedUrls(paths, LINK_SECONDS);
      for (const x of signed.data ?? []) if (x.path && x.signedUrl && !x.error) links.set(x.path, x.signedUrl);
    }
    return Object.fromEntries(rows.map((r) => { const logo = r.logo_path ? links.get(r.logo_path) : undefined;
      return [r.user_id, { shell: r.shell, grill: r.grill, ...(r.logo_path ? { logoPath: r.logo_path } : {}), ...(logo ? { logo } : {}) }]; }));
  },
});
/** Chosen helmets for drawing. Decoration only, so a failed read just falls back to the automatic colours. */
export function useHelmetPicks(dealershipId: string): HelmetPicks { return useQuery(leagueHelmetsQuery(dealershipId)).data ?? {}; }

/** What to do with the logo on save: leave it, put a new picture on, or take it off. */
export type LogoChange = { file: Blob } | "remove" | undefined;
/**
 * Saves the signed-in person's own helmet, and their logo when it changed. The database refuses anyone else's
 * helmet, any dealership they cannot open and any logo outside their own folder. Throws when nothing was saved.
 */
export function useSaveHelmet(dealershipId: string) {
  const qc = useQueryClient();
  return async (userId: string, pick: { shell: string; grill: string }, logo?: LogoChange) => {
    const key = leagueHelmetsQuery(dealershipId).queryKey;
    const old = qc.getQueryData(key)?.[userId]?.logoPath;
    const saved = await supabase.rpc("league_set_helmet", { _d: dealershipId, _shell: pick.shell, _grill: pick.grill });
    if (saved.error) throw saved.error;
    if (logo) {
      let path: string | null = null;
      if (logo !== "remove") {
        path = `${dealershipId}/${userId}/logo-${Date.now().toString(36)}.png`;
        const up = await supabase.storage.from(LOGOS).upload(path, logo.file, { contentType: "image/png" });
        if (up.error) throw up.error;
      }
      // The database takes an empty value as "no logo"; the generated type only lists text.
      const set = await supabase.rpc("league_set_helmet_logo", { _d: dealershipId, _path: path as unknown as string });
      if (set.error) { if (path) await supabase.storage.from(LOGOS).remove([path]); throw set.error; }
      if (old && old !== path) await supabase.storage.from(LOGOS).remove([old]); // tidy-up only; a leftover file is not shown anywhere
    }
    await qc.invalidateQueries({ queryKey: key });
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
