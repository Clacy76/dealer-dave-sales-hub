import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { HILINE_PHOTO_DEALERSHIP } from "./photo-csv";
import { HILINE_PHOTO_SOURCE_ID } from "./photo-bridge.server";
import { dailyPolicySchema } from "./daily-sync";

export const getDailySyncPolicy = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const owner = await context.supabase.rpc("is_dealer_owner", { _u: context.userId, _d: HILINE_PHOTO_DEALERSHIP });
  if (owner.data !== true) throw new Error("HiLine owner required");
  const result = await context.supabase.from("feed_daily_policies").select("*").eq("source_id", HILINE_PHOTO_SOURCE_ID).maybeSingle();
  if (result.error) throw new Error("Daily status unavailable");
  return result.data;
});
export const saveDailySyncPolicy = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => dailyPolicySchema.parse(d)).handler(async ({ context, data }) => {
  const result = await context.supabase.rpc("save_hiline_daily_policy", { p_policy: data });
  if (result.error) throw new Error("Daily policy rejected; verify owner access and passed canary");
  return result.data;
});