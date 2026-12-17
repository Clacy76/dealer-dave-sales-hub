import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type LeagueScore = { user_id: string; ab: number; onb: number; hr: number; fouls: number; outs: number; lob: number; calls: number; csi: number; dave: number; scans: number; today_pts: number; pts: number; max_day_hr: number; sat_appts: number; weekend_appts: number };
export type LeagueMatchup = { id: string; home_user: string; away_user: string | null; home_points: number | null; away_points: number | null; bye_target: number | null; bye_beaten: boolean | null };
export type LeagueEntry = { id: string; user_id: string; kind: "call" | "csi"; local_day: string; quantity: number; source_ref: string; note: string | null; created_at: string; voided_at: string | null; void_reason: string | null };
export type LeagueBoard = {
  week_start: string; current_week: string; today: string; status: "none" | "open" | "final"; is_manager: boolean; me: string; eligible: number;
  can_finalize: boolean; finalized_at?: string | null; matchups: LeagueMatchup[]; scores: LeagueScore[]; entries: LeagueEntry[];
  standings: { user_id: string; w: number; l: number; t: number; challenges: number }[]; names: Record<string, string>; weeks: { week_start: string; status: "open" | "final" }[];
};

/** One database call, already limited to what the signed-in person may see at this dealership. */
export const leagueBoardQuery = (dealershipId: string, week: string | null = null) => queryOptions({
  queryKey: ["league-board", dealershipId, week],
  refetchInterval: 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("league_board", week ? { _d: dealershipId, _week: week } : { _d: dealershipId });
    if (error) throw error;
    return data as unknown as LeagueBoard;
  },
});

export async function finalizeLeagueWeek(dealershipId: string, week: string) {
  const { data, error } = await supabase.rpc("league_finalize_week", { _d: dealershipId, _week: week });
  if (error) throw error;
  return data as unknown as { status: "final"; already_final: boolean };
}
export async function recordLeagueEntry(input: { dealershipId: string; userId: string; kind: "call" | "csi"; day: string; quantity: number; sourceRef: string; note: string }) {
  const { error } = await supabase.rpc("league_record_entry", { _d: input.dealershipId, _user: input.userId, _kind: input.kind, _day: input.day, _quantity: input.quantity, _source_ref: input.sourceRef, _note: input.note });
  if (error) throw error;
}
export async function voidLeagueEntry(id: string, reason: string) {
  const { error } = await supabase.rpc("league_void_entry", { _id: id, _reason: reason });
  if (error) throw error;
}

export type LeaguePending = { kind: "sale" | "arrival"; id: string; user_id: string; who: string; when: string };
/** Rep-marked sales and arrivals around this week that no manager has confirmed yet; read under the manager's own access. */
export const leaguePendingQuery = (dealershipId: string, week: string) => queryOptions({
  queryKey: ["league-pending", dealershipId, week],
  refetchInterval: 60_000,
  queryFn: async (): Promise<LeaguePending[]> => {
    const day = (n: number) => new Date(Date.parse(`${week}T00:00:00Z`) + n * 86_400_000).toISOString();
    const who = (c: { first_name: string | null; last_name: string | null } | null) => [c?.first_name, c?.last_name].filter(Boolean).join(" ") || "Customer";
    const [sales, arrivals] = await Promise.all([
      supabase.from("customers").select("id, assigned_to, first_name, last_name, updated_at").eq("dealership_id", dealershipId).eq("status", "sold")
        .is("sale_confirmed_at", null).not("assigned_to", "is", null).gte("updated_at", day(-1)).lt("updated_at", day(8)).order("updated_at").limit(200),
      supabase.from("appointments").select("id, assigned_to, starts_at, customer:customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("status", "completed")
        .is("arrival_confirmed_at", null).neq("kind", "phone").gte("starts_at", day(-1)).lt("starts_at", day(8)).order("starts_at").limit(200),
    ]);
    if (sales.error) throw sales.error;
    if (arrivals.error) throw arrivals.error;
    return [
      ...sales.data.map((c) => ({ kind: "sale" as const, id: c.id, user_id: c.assigned_to!, who: who(c), when: c.updated_at })),
      ...arrivals.data.map((a) => ({ kind: "arrival" as const, id: a.id, user_id: a.assigned_to, who: who(a.customer), when: a.starts_at })),
    ];
  },
});
export async function confirmLeaguePlay(kind: "sale" | "arrival", id: string) {
  const { error } = await supabase.rpc("league_confirm", { _kind: kind, _id: id });
  if (error) throw error;
}
